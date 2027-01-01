package com.pluto.ndi.capabilities;

import com.pluto.ndi.shared.audit.AuditWriter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.ImportWorkflow;

import org.apache.poi.ss.usermodel.Workbook;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.*;

import static com.pluto.ndi.capabilities.GewuDeploymentService.failure;
import static com.pluto.ndi.capabilities.GewuDeploymentService.invalid;

@Service
class MonthlyTokenImport {
    private final AuditWriter operationAudit;

    private final IntelligenceService agents;
    private final ObjectMapper json;

    MonthlyTokenImport(AuditWriter operationAudit, IntelligenceService agents, ObjectMapper json) {
        this.operationAudit = operationAudit;
        this.agents = agents;
        this.json = json;
    }

    public record Row(String key, int sourceRow, String province, String agent, String month,
            String amount, boolean screenshot, String status, String message, String warning) {}
    public record Preview(String sheet, List<String> sheets, List<Row> rows, String fingerprint) {}
    private record Checked(Row row, UUID agent, UUID existing, MonthlyTokenWorkbook.Image image,
            List<String> failureReasons) {}
    private record AgentMonth(UUID agent, String month) {}
    private record AgentMatch(String province, String name, String project, String systemId) {}

    @Transactional(readOnly = true)
    public Preview preview(UUID actor, byte[] file, String sheet, int year) {
        agents.scope(actor, IntelligenceKind.AGENTS_LIVE, "import");
        var workbook = workbook(file, sheet, year);
        var rows = check(actor, workbook, year).stream().map(Checked::row).toList();
        return new Preview(workbook.sheet(), workbook.sheets(), rows,
                fingerprint(actor, file, workbook.sheet(), year, rows));
    }

    @Transactional
    public byte[] originalFailedRows(UUID actor, byte[] file, String sheet, int year,
            String expectedFingerprint) throws IOException {
        // 月度导入不持久化任务，重新校验并核对屏幕上的预检版本。
        agents.scope(actor, IntelligenceKind.AGENTS_LIVE, "import");
        var workbook = workbook(file, sheet, year);
        var checked = check(actor, workbook, year);
        var rows = checked.stream().map(Checked::row).toList();
        if (!fingerprint(actor, file, workbook.sheet(), year, rows).equals(expectedFingerprint))
            throw failure(HttpStatus.CONFLICT, "预检结果已变化，请重新预检后导出");
        var failures = new LinkedHashMap<Integer, List<String>>();
        for (var item : checked) {
            var row = item.row();
            if (!item.failureReasons().isEmpty()) {
                var reasons = failures.computeIfAbsent(row.sourceRow(), ignored -> new ArrayList<>());
                item.failureReasons().forEach(reason -> reasons.add(row.month() + "：" + reason));
            }
        }
        if (failures.isEmpty()) throw invalid("当前没有预检失败的数据");
        var bytes = ExcelWorkbook.originalRows(file, workbook.sheet(), 1, failures);
        operationAudit.record(actor, "MONTHLY_USAGE", null, "FAILED_ROWS_EXPORTED", Map.of("count", failures.size()));
        return bytes;
    }

    private String fingerprint(UUID actor, byte[] file, String sheet, int year, List<Row> rows) {
        try {
            return ImportWorkflow.sha256(
                    json.writeValueAsBytes(List.of(actor, ImportWorkflow.sha256(file), sheet, year, rows)));
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("无法核对月度 Token 预检结果", failure);
        }
    }

    @Transactional
    public int confirm(UUID actor, byte[] file, String sheet, int year, List<String> selection) {
        agents.scope(actor, IntelligenceKind.AGENTS_LIVE, "import");
        if (selection == null || selection.isEmpty()
                || new HashSet<>(selection).size() != selection.size())
            throw invalid("请至少选择一条通过预检的记录");
        var selected = Set.copyOf(selection);
        var rows = check(actor, workbook(file, sheet, year), year).stream()
                .filter(row -> selected.contains(row.row().key()) && row.row().status().equals("READY"))
                .sorted(Comparator.comparing(Checked::agent).thenComparing(row -> row.row().month()))
                .toList();
        if (rows.size() != selected.size())
            throw failure(HttpStatus.CONFLICT, "所选记录已变化，请重新预检");
        // 同一智能体的月度变更共用锁和历史读取，维持智能体锁的固定顺序。
        var byAgent = new LinkedHashMap<UUID, List<IntelligenceService.ImportedToken>>();
        for (var item : rows) {
            var image = item.image();
            byAgent.computeIfAbsent(item.agent(), ignored -> new ArrayList<>())
                    .add(new IntelligenceService.ImportedToken(item.row().month(), item.row().amount(),
                            item.existing(), image == null ? null : image.type(), image == null ? null : image.data()));
        }
        AuditWriter.aggregate(() -> byAgent.forEach((agent, updates) -> agents.importTokens(actor, agent, updates)));
        var batch = UUID.randomUUID();
        operationAudit.record(actor, "MONTHLY_USAGE", batch, "MONTHLY_IMPORT_COMPLETED", Map.of(
                "batchId", batch, "importedRows", rows.size(), "records", byAgent.keySet().stream().limit(10).toList()));
        return rows.size();
    }

    private List<Checked> check(UUID actor, MonthlyTokenWorkbook.Content workbook, int year) {
        var matches = new HashMap<AgentMatch, List<IntelligenceService.Entry>>();
        var history = new HashMap<UUID, List<IntelligenceService.Token>>();
        var counts = new HashMap<AgentMonth, Integer>();
        var result = new ArrayList<Checked>();
        for (var line : workbook.lines()) {
            var keyForAgent = line.systemId().isBlank()
                    ? new AgentMatch(line.province(), line.agent(), line.project(), "")
                    : new AgentMatch("", "", "", line.systemId());
            var choices = matches.computeIfAbsent(keyForAgent, key ->
                    agents.matchTokenAgents(actor, key.province(), key.name(), key.project(), key.systemId()));
            String month = "%04d-%02d".formatted(year, line.month());
            var agent = choices.size() == 1 ? choices.getFirst() : null;
            UUID agentId = agent == null ? null : agent.id();
            var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
            if (!line.error().isEmpty()) errors.add("Token 量",line.error());
            var parsedAmount = errors.get("Token 量", () -> IntelligenceService.decimal(line.amount(), "Token 量"));
            String error = line.error();
            if (agent == null) {
                error = choices.isEmpty() ? "未找到有权限的智能体，请核对省分、智能体名称和应用项目名称，或填写系统 ID"
                        : "存在重名智能体，请补齐应用项目名称或填写系统 ID";
            }
            if (!error.isEmpty()) errors.add("智能体",error);
            error = String.join("；",errors.messages());
            String status = "FAILED";
            String message = error;
            UUID existing = null;
            if (agentId != null) counts.merge(new AgentMonth(agentId, month), 1, Integer::sum);
            if (error.isEmpty()) {
                try {
                    var amount = parsedAmount;
                    var old = history.computeIfAbsent(agentId, id -> agents.importTokenHistory(actor, id)).stream()
                            .filter(item -> item.month().equals(month)).findFirst().orElse(null);
                    if (old == null) {
                        status = "READY";
                        message = "新增月度记录";
                    } else if (amount.compareTo(IntelligenceService.decimal(old.amount(), "Token 量")) != 0) {
                        message = "同月已登记不同用量，已保留原记录";
                    } else {
                        status = "SKIPPED";
                        message = "已有相同用量";
                    }
                } catch (com.pluto.ndi.shared.web.BusinessException e) {
                    message = e.getMessage();
                }
            }
            var key = line.row() + ":" + month + ":" + agentId + ":" + existing;
            var row = new Row(key, line.row(), agent == null ? line.province() : agent.fields().get("省分"),
                    agent == null ? line.agent() : agent.fields().getOrDefault("智能体名称", ""), month,
                    line.amount(), line.image() != null, status, message, line.warning());
            result.add(new Checked(row, agentId, existing, line.image(),
                    "FAILED".equals(status) ? Arrays.asList(message.split("；")) : List.of()));
        }
        return result.stream().map(item -> {
            var row = item.row();
            if (item.agent() == null || counts.get(new AgentMonth(item.agent(), row.month())) < 2) return item;
            var reasons = new ArrayList<>(item.failureReasons());
            reasons.add("文件内存在同一智能体同月的重复记录");
            return new Checked(new Row(row.key(), row.sourceRow(), row.province(), row.agent(), row.month(),
                    row.amount(), row.screenshot(), "FAILED", String.join("；", reasons), row.warning()),
                    item.agent(), item.existing(), item.image(), reasons);
        }).toList();
    }

    private MonthlyTokenWorkbook.Content workbook(byte[] file, String sheet, int year) {
        if (year < 1900 || year > 9999) throw invalid("请填写四位统计年份");
        try {
            return MonthlyTokenWorkbook.read(file, sheet);
        } catch (IllegalArgumentException e) {
            throw invalid(e.getMessage());
        } catch (IOException e) {
            throw invalid("无法读取 Excel 文件，请检查工作簿格式");
        }
    }
}
