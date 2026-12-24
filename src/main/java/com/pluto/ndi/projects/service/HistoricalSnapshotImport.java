package com.pluto.ndi.projects.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.projects.domain.*;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository;
import com.pluto.ndi.projects.mapper.ProjectTrendImportMapper;
import com.pluto.ndi.shared.imports.ImportModels.Batch;
import com.pluto.ndi.shared.imports.ImportModels.RealSnapshotConflict;
import com.pluto.ndi.shared.imports.ImportModels.Row;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelTemplateStyles;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.Rule;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.ErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class HistoricalSnapshotImport extends TabularImportEngine<HistoricalSnapshotImport.Detail> {
    private static final String MONTH = "快照月份", STAGE = "月末阶段",
            PROVINCE = "月末归属省分", CITY = "地市", INDUSTRY = "月末客户所属行业",
            TOTAL = "月末项目总金额";
    private static final List<String> PRODUCTS = Arrays.stream(ProjectCategory.values())
            .map(product -> product.label() + "月末金额").toList();
    private static final List<String> REQUIRED = java.util.stream.Stream.concat(
            List.of(MONTH, STAGE, PROVINCE, CITY, TOTAL).stream(), PRODUCTS.stream()).toList();
    private final JdbcTemplate jdbc;
    private final OrganizationDirectory organizations;
    private final IdentityDirectory identities;
    private final ProjectMonthlySnapshotRepository snapshots;
    private final ProjectTrendImportMapper supplements;
    private final Clock clock;

    public record Detail(YearMonth month, UUID province, UUID city, String stage,
                         BigDecimal total, Map<String, BigDecimal> products) {}
    private final AuditWriter audit;
    private ImportTemplateProvider templates;

    @Autowired(required = false)
    void setTemplateProvider(ImportTemplateProvider templates) {
        this.templates = templates;
    }

    public HistoricalSnapshotImport(NamedParameterJdbcTemplate named, JdbcTemplate jdbc,
            ImportWorkbookDirectory files, ObjectMapper json, Clock clock, AuditWriter audit,
            OrganizationDirectory organizations, IdentityDirectory identities,
            ProjectMonthlySnapshotRepository snapshots, ProjectTrendImportMapper supplements) {
        super(new ImportTaskStore(named, json, "snapshot"), files, json, clock, audit, "snapshot");
        this.jdbc = jdbc;
        this.organizations = organizations;
        this.identities = identities;
        this.snapshots = snapshots;
        this.supplements = supplements;
        this.clock = clock;
        this.audit = audit;
    }

    @Override
    public void authorize(UUID actor) {
        if (identities.findProjectUser(actor).filter(user -> user.roleCodes().contains("SYSTEM_ADMIN")).isEmpty())
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
    }

    @Override
    public List<String> fields() {
        return java.util.stream.Stream.concat(REQUIRED.stream(), List.of(INDUSTRY).stream()).toList();
    }

    @Override
    protected List<Rule> rules() {
        return fields().stream().map(field -> new Rule(field,
                REQUIRED.contains(field) ? "REQUIRED" : "OPTIONAL",
                field.equals(MONTH) ? "整月全量替换；若命中已有真实快照月份，须经系统管理员二次强确认覆盖" : "")).toList();
    }

    @Override
    protected List<String> missing(Map<String, String> mapping) {
        return ImportWorkflow.missing(mapping, REQUIRED);
    }

    public byte[] template() throws java.io.IOException {
        var cities = organizations.findEnabledCities();
        var groups = new LinkedHashMap<String, List<String>>();
        organizations.findEnabledProvinces().forEach(province -> groups.put(province.name(),
                cities.stream().filter(city -> city.provinceId().equals(province.id())).map(city -> city.name()).toList()));
        var industries = jdbc.query("SELECT industry_name FROM project_industry_reference WHERE enabled = TRUE ORDER BY industry_code",
                (row, index) -> row.getString(1));
        var config = templates == null ? null : templates.activeTemplate(ImportTemplateKey.HISTORICAL_SNAPSHOTS);
        var columns = ExcelTemplateStyles.resolveColumns(fields(), config, this::templateHeader);
        var instructions = List.of(
                "仅系统管理员可补录已结束的月份。快照月份按 YYYY-MM 填写；若命中已有真实快照的月份，须在预检页确认红色覆盖预警并通过二次强确认后方可替换。",
                "每行计一个项目，不去重。同月须全量填写并全部选中，确认后整月替换该月旧补录，其他月份不变。",
                "月末阶段、月末归属省分、地市必填，月末客户所属行业选填。请从启用的下拉选项选择，修改省分后重新选择地市。",
                "月末项目总金额和四项产品月末金额均必填，单位为万元，非负且最多两位小数。未使用的产品填 0，产品合计不得超过总金额。");
        return ExcelWorkbook.guidedTemplate(columns, Set.of(), instructions, dropdowns -> {
            dropdowns.list(STAGE, Arrays.stream(ProjectStage.values()).filter(stage -> stage != ProjectStage.CONVERTED && stage != ProjectStage.LEGACY_SIGNED).map(ProjectStage::label).toList());
            dropdowns.dependent(PROVINCE, CITY, groups);
            dropdowns.list(INDUSTRY, industries);
        });
    }

    private String templateHeader(String field) {
        return switch (field) {
            case MONTH -> ExcelHeader.required(field,
                    YearMonth.now(clock.withZone(ZoneId.of("Asia/Shanghai"))).minusMonths(1).toString());
            case STAGE -> ExcelHeader.required(field, ProjectStage.COLLECTION.label());
            case PROVINCE -> ExcelHeader.required(field, "广东省");
            case CITY -> ExcelHeader.required(field, "广州市");
            case INDUSTRY -> ExcelHeader.optional(field, "装备");
            case TOTAL -> ExcelHeader.required(field, "100");
            default -> ExcelHeader.required(field, "25");
        };
    }

    private YearMonth closedMonth(String text) {
        try {
            if (!text.matches("[0-9]{4}-[0-9]{2}")) throw invalid("快照月份须为 YYYY-MM");
            var month = YearMonth.parse(text);
            if (month.getYear() < 1000 || !month.isBefore(YearMonth.now(clock.withZone(ZoneId.of("Asia/Shanghai")))))
                throw invalid("仅支持已结束月份");
            return month;
        } catch (DateTimeException exception) {
            throw invalid("快照月份无效");
        }
    }

    @Override
    protected Detail validate(UUID actor, Map<String, String> cells) {
        return validateCells(cells);
    }

    @Override
    protected java.util.function.Function<Map<String, String>, Detail> batchValidator(UUID actor) {
        return this::validateCells;
    }

    private Detail validateCells(Map<String, String> cells) {
        var errors = new ValidationErrors();
        var month = errors.get(MONTH, () -> closedMonth(text(cells, MONTH)));
        var stage = errors.get(STAGE, () -> Arrays.stream(ProjectStage.values())
                .filter(item -> item.matchesHistoricalValue(text(cells, STAGE))).findFirst().orElseThrow(() -> invalid("月末阶段无效")));
        var location = organizations.findEnabledLocationByNames(text(cells, PROVINCE), text(cells, CITY)).orElse(null);
        if (location == null) errors.add(PROVINCE + "/" + CITY, "月末省分和地市不匹配");
        String industry = text(cells, INDUSTRY);
        if (!industry.isEmpty()) errors.get(INDUSTRY, () -> jdbc.query(
                "SELECT industry_code FROM project_industry_reference WHERE industry_name=?",
                (row,index) -> row.getString(1), industry).stream().findFirst().orElseThrow(() -> invalid("月末客户所属行业未匹配字典")));
        var total = errors.get(TOTAL, () -> amount(cells,TOTAL));
        var products = PRODUCTS.stream().map(field -> errors.get(field, () -> amount(cells,field))).toList();
        if (total != null && products.stream().allMatch(Objects::nonNull)
                && products.stream().reduce(BigDecimal.ZERO,BigDecimal::add).compareTo(total)>0) errors.add(TOTAL,"产品金额合计不得超过月末项目总金额");
        errors.throwIfAny(this::invalid);
        var amounts = new LinkedHashMap<String, BigDecimal>();
        for (int index = 0; index < PRODUCTS.size(); index++)
            amounts.put(ProjectCategory.values()[index].name(), products.get(index));
        return new Detail(month, location.provinceId(), location.cityId(), stage.name(), total, amounts);
    }

    private static String text(Map<String, String> cells, String field) {
        return cells.getOrDefault(field, "").strip();
    }

    private BigDecimal amount(Map<String, String> cells, String field) {
        try {
            String raw = text(cells, field).replace(",", "");
            if (!raw.matches("[0-9]{1,16}(\\.[0-9]{1,2})?")) throw invalid(field + "必填，须为非负金额且最多两位小数");
            return new BigDecimal(raw).setScale(2);
        } catch (NumberFormatException exception) {
            throw invalid(field + "金额无效");
        }
    }

    @Override
    protected Object duplicateKey(Detail value) { return null; }

    @Override
    protected boolean duplicate(Detail value) { return false; }

    @Override
    protected UUID create(UUID actor, Map<String, String> cells) {
        throw invalid("请通过完整导入任务确认整月数据");
    }

    private Set<YearMonth> selectedMonths(List<Row> rows, Set<Integer> selected) {
        var months = new TreeSet<YearMonth>();
        rows.stream().filter(row -> selected.contains(row.rowNumber()))
                .forEach(row -> months.add(closedMonth(text(cells(row), MONTH))));
        return months;
    }

    @Override
    protected Batch enrichPreviewBatch(UUID actor, Batch batch) {
        var months = new TreeSet<YearMonth>();
        var currentMonth = YearMonth.now(clock.withZone(ZoneId.of("Asia/Shanghai")));
        for (var row : batch.rows()) {
            String raw = text(cells(row), MONTH);
            if (!raw.matches("[0-9]{4}-[0-9]{2}")) continue;
            try {
                var parsed = YearMonth.parse(raw);
                if (parsed.getYear() >= 1000 && parsed.isBefore(currentMonth)) {
                    months.add(parsed);
                }
            } catch (DateTimeException ignored) {
                // 非法月份由行级校验报错，此处仅采集有效已结束月份。
            }
        }
        var conflicts = new ArrayList<RealSnapshotConflict>();
        for (var month : months) {
            if (snapshots.protectsRealMonth(month, false)) {
                var summary = snapshots.monthSummary(month, false);
                conflicts.add(new RealSnapshotConflict(
                        month.toString(),
                        summary.recordCount(),
                        summary.totalAmount().setScale(2, RoundingMode.HALF_UP).toPlainString()));
            }
        }
        return batch.withRealSnapshotConflicts(conflicts);
    }

    @Override
    protected Object beforeConfirm(
            UUID actor, UUID batch, List<Row> rows, Set<Integer> selected, ConfirmOptions options) {
        authorize(actor);
        var months = selectedMonths(rows, selected);
        for (var row : rows) {
            // 无法识别月份的行必须先修正，避免把它遗漏在整月替换之外。
            var month = closedMonth(text(cells(row), MONTH));
            if (months.contains(month) && (!"READY".equals(row.status()) || !selected.contains(row.rowNumber())))
                throw invalid(month + " 须修正全部失败行并选中该月全部记录，不能部分覆盖");
        }
        snapshots.lockControl();
        var protectedHits = new ArrayList<YearMonth>();
        for (var month : months) {
            if (snapshots.protectsRealMonth(month, true)) {
                protectedHits.add(month);
            }
        }
        var overwrittenBefore = new LinkedHashMap<YearMonth, ProjectMonthlySnapshotRepository.MonthSummary>();
        if (!protectedHits.isEmpty()) {
            var requestedMonths = options.overwriteMonths() == null
                    ? Set.<String>of()
                    : options.overwriteMonths().stream()
                            .filter(Objects::nonNull)
                            .map(String::strip)
                            .filter(s -> !s.isEmpty())
                            .collect(Collectors.toSet());
            var unconfirmed = protectedHits.stream()
                    .map(YearMonth::toString)
                    .filter(m -> !options.overwriteConfirmed() || !requestedMonths.contains(m))
                    .toList();
            if (!unconfirmed.isEmpty()) {
                throw invalid(String.join("、", unconfirmed)
                        + " 已有真实快照或已完成真实月末计算，须显式确认覆盖并指定待覆盖月份后方可替换");
            }
            for (var month : protectedHits) {
                overwrittenBefore.put(month, snapshots.monthSummary(month, true));
                snapshots.deleteMonthSnapshots(month);
            }
        }
        for (var month : months) {
            supplements.begin(batch, month, actor, Instant.now(clock));
        }
        return overwrittenBefore;
    }

    @Override
    protected UUID createValidated(UUID actor, UUID batch, Map<String, String> cells, Detail value, UUID approver) {
        supplements.addRow(batch, value.month(), value.province(), value.city(), value.stage(), value.total(), value.products());
        return ProjectTrendImportMapper.datasetId(batch, value.month());
    }

    @Override
    protected void afterConfirm(
            UUID actor,
            UUID batch,
            List<Row> rows,
            Set<Integer> selected,
            ConfirmOptions options,
            Object confirmContext) {
        @SuppressWarnings("unchecked")
        var overwritten = confirmContext instanceof Map<?, ?> map
                ? (Map<YearMonth, ProjectMonthlySnapshotRepository.MonthSummary>) map
                : Map.<YearMonth, ProjectMonthlySnapshotRepository.MonthSummary>of();
        for (var month : selectedMonths(rows, selected)) {
            var payload = new LinkedHashMap<>(supplements.activate(batch, month));
            var before = overwritten.get(month);
            if (before != null) {
                payload.put("overwriteRealSnapshot", true);
                payload.put("beforeRecordCount", before.recordCount());
                payload.put("beforeTotalAmount", before.totalAmount().setScale(2, RoundingMode.HALF_UP).toPlainString());
            } else {
                payload.put("overwriteRealSnapshot", false);
            }
            audit.record(actor, "PROJECT_TREND_IMPORT", ProjectTrendImportMapper.datasetId(batch, month),
                    "HISTORICAL_TREND_MONTH_REPLACED", payload);
        }
    }

    public List<Map<String, Object>> importedMonths(UUID actor) {
        authorize(actor);
        return supplements.months();
    }

    /** 兼容旧入口但禁止手工声明整月完整，须通过完整文件确认。 */
    public void completeMonth(UUID actor, String monthText) {
        authorize(actor);
        throw invalid("请导入该月全部明细并确认；系统会自动完成整月替换，无需单独标记完整");
    }

    public List<Map<String, Object>> oldRevisions(UUID actor) {
        authorize(actor);
        return jdbc.queryForList("""
                SELECT p.project_code, r.month_start, BIN_TO_UUID(r.source_id) approval_id,
                       r.revision_no, a.submitted_at, a.decided_at,
                       r.before_stage_code, r.after_stage_code, r.before_total_amount, r.after_total_amount,
                       r.before_network_amount, r.before_gewu_amount, r.before_big_data_amount, r.before_wangwu_amount
                FROM project_monthly_snapshot_revision r
                JOIN project_approval_request a ON a.id=r.source_id
                JOIN project_project p ON p.id=r.project_id
                WHERE r.source_kind='APPROVAL'
                  AND r.month_start < DATE_FORMAT(DATE_ADD(a.decided_at, INTERVAL 8 HOUR), '%Y-%m-01')
                ORDER BY r.month_start, p.project_code, r.revision_no
                """);
    }

    @Override
    protected BusinessException invalid(String message) { return error(HttpStatus.BAD_REQUEST, message); }
    @Override
    protected BusinessException conflict() { return error(HttpStatus.CONFLICT, "导入任务已变化，请重新预检"); }
    private BusinessException error(HttpStatus status, String message) {
        return new BusinessException(new ErrorCode() {
            public HttpStatus status() { return status; }
            public String code() { return "HISTORICAL_SNAPSHOT_" + status.name(); }
            public String title() { return message; }
            public String message() { return message; }
        });
    }
}
