package com.pluto.ndi.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.domain.IdentityErrorCode;
import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.dto.AccountImportRequest.Confirm;
import com.pluto.ndi.identity.mapper.AccountImportMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.*;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.*;
import java.io.*;
import java.time.Clock;
import java.util.*;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Sheet;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.pluto.ndi.identity.service.AccountImportRules.value;
import static com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.*;

@Service
@Transactional
public class AccountImportService extends TabularImportEngine<AdminAccountCommand> {
    private final IdentityAdministrationService admin;
    private final ImportTemplateProvider templates;
    private final AccountImportMapper mapper;
    private final PasswordEncoder passwords;
    private final AuditWriter audit;

    public AccountImportService(IdentityAdministrationService admin, ImportTemplateProvider templates,
            AccountImportMapper mapper, PasswordEncoder passwords, ImportSourceStore files,
            ObjectMapper json, Clock clock, AuditWriter audit) {
        super(mapper, files, json, clock, audit, "account");
        this.admin = admin;
        this.templates = templates;
        this.mapper = mapper;
        this.passwords = passwords;
        this.audit = audit;
    }

    @Override protected void authorize(UUID actor) { admin.requireAdministrator(actor); }

    private List<ImportTemplateFieldConfig> columns() {
        return templates.activeTemplate(ImportTemplateKey.ACCOUNTS).fields();
    }

    @Override protected List<String> fields() {
        return columns().stream().map(ImportTemplateFieldConfig::fieldKey).toList();
    }

    private boolean required(ImportTemplateFieldConfig field) {
        return field.requirement() == REQUIRED || Boolean.TRUE.equals(field.configuredRequired());
    }

    @Override protected List<Rule> rules() {
        return columns().stream().map(f -> new Rule(f.fieldKey(),
                required(f) ? "REQUIRED" : f.requirement().name(), f.customNote())).toList();
    }

    @Override protected List<String> missing(Map<String,String> mapping) {
        return columns().stream().filter(this::required)
                .filter(f -> value(mapping, f.fieldKey()).isEmpty()).map(ImportTemplateFieldConfig::label).toList();
    }

    public byte[] template(UUID actor) throws IOException {
        authorize(actor);
        var specs = columns().stream().map(f -> new ExcelTemplateStyles.ColumnSpec(
                f.fieldKey(), f.label(), f.requirement() == REQUIRED ? REQUIRED :
                        Boolean.TRUE.equals(f.configuredRequired()) ? CONDITIONAL : OPTIONAL, f.customNote())).toList();
        return ExcelWorkbook.guidedTemplate(specs, Set.of("loginName"),
                List.of("浅琥珀底为配置必填邮箱。省分、地市按角色校验，详见备注。"), null, true);
    }

    @Override protected ExcelWorkbook.Inspection inspect(String fileName, byte[] data) throws IOException {
        // 检查隐藏工作表及被通用表头候选过滤的行，存入对象存储之前拒绝密码列。
        var configured = columns();
        var keys = configured.stream().map(ImportTemplateFieldConfig::fieldKey).toList();
        return ExcelWorkbook.inspect(fileName, data, keys, sourceHeaders(), false, book -> {
            var labels = new HashMap<String, String>();
            configured.forEach(field -> labels.put(field.label(), field.fieldKey()));
            for (var sheet : book) {
                var layout = templateLayout(sheet, labels);
                for (var row : sheet) {
                    for (var cell : row) {
                        var type = cell.getCellType() == CellType.FORMULA
                                ? cell.getCachedFormulaResultType() : cell.getCellType();
                        if (type != CellType.STRING) continue;
                        var header = java.text.Normalizer.normalize(cell.getStringCellValue(),
                                java.text.Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).replaceAll("[\\s_-]", "");
                        if ((header.contains("密码") || header.contains("password") || header.equals("pwd"))
                                && !isTemplateContent(cell, layout, labels.keySet()))
                            throw invalid("请删除密码列后重新上传");
                    }
                }
            }
        });
    }

    // 以文件自身的完整表头定位字段，兼容下载后调整列序或备注的旧模板。
    private static Map<String, Integer> templateLayout(Sheet sheet, Map<String, String> labels) {
        var book = sheet.getWorkbook();
        int index = book.getSheetIndex(sheet);
        var header = sheet.getRow(0);
        if (book.isSheetHidden(index) || book.isSheetVeryHidden(index)
                || header == null || header.getLastCellNum() != labels.size()) return Map.of();
        var layout = new HashMap<String, Integer>();
        for (var cell : header) {
            if (cell.getCellType() != CellType.STRING) return Map.of();
            var key = labels.get(cell.getStringCellValue().strip());
            if (key == null) return Map.of();
            layout.put(key, cell.getColumnIndex());
        }
        return layout.size() == labels.size() ? layout : Map.of();
    }

    private static boolean isTemplateContent(Cell cell, Map<String, Integer> layout,
            Set<String> labels) {
        var row = cell.getRow();
        if (layout.isEmpty() || cell.getCellType() != CellType.STRING
                || row.getRowNum() == 0 || row.getLastCellNum() > layout.size()) return false;
        // 重复表头可能再次换序或替换列名。只看模板标签和单元格位置，业务字段留给预检。
        int headerLabels = 0;
        int populated = 0;
        for (var other : row) {
            if (other.getCellType() == CellType.BLANK) continue;
            if (other.getCellType() == CellType.STRING) {
                String text = other.getStringCellValue().strip();
                if (text.isEmpty()) continue;
                if (labels.contains(text)) headerLabels++;
            }
            populated++;
        }
        if (headerLabels >= 2) return false;
        if (ExcelTemplateStyles.isNoteRow(row)) return row.getRowNum() == 1;
        int column = cell.getColumnIndex();
        if (column != layout.get("displayName") && column != layout.get("email")) return false;
        // 除当前关键词外只有空格或模板列名时，按独立列名或局部表头拦截。
        return populated > headerLabels + 1;
    }

    @Override protected List<ExcelWorkbook.Line> read(byte[] data, Configuration config) throws IOException {
        var lines = ExcelWorkbook.read(data, config.sheetName(), config.headerRowNo(), config.fieldMapping(),
                fields(), (key, cell) -> "loginName".equals(key)
                        ? java.math.BigDecimal.valueOf(cell.getNumericCellValue()).stripTrailingZeros().toPlainString()
                        : null, false);
        if (lines.size() > ExcelImportLimits.MAX_ROWS) throw invalid("导入行数超过上限");
        return lines;
    }

    @Override public Task save(UUID actor, UUID id, long version, int step, Configuration config,
            List<Integer> selected) {
        authorize(actor);
        if (config == null || config.fieldMapping() == null
                || !fields().containsAll(config.fieldMapping().keySet()))
            throw invalid("仅允许映射账号模板字段");
        return super.save(actor, id, version, step, config, selected);
    }

    private boolean emailRequired() {
        return columns().stream().anyMatch(f -> "email".equals(f.fieldKey()) && required(f));
    }

    @Override protected AdminAccountCommand validate(UUID actor, Map<String,String> cells) {
        var directory = admin.configuration(actor);
        return AccountImportRules.parse(cells, directory.provinces(), directory.cities(), emailRequired());
    }

    @Override protected Object duplicateKey(AdminAccountCommand command) { return command.loginName(); }

    @Override protected Batch validateRows(UUID actor, UUID batch, List<Row> rows) {
        return check(actor, batch, rows).preview();
    }

    private record Checked(Batch preview, Map<Integer,AdminAccountCommand> commands, boolean duplicate) {}

    private Checked check(UUID actor, UUID batch, List<Row> rows) {
        var directory = admin.configuration(actor);
        boolean requireEmail = emailRequired();
        var source = new LinkedHashMap<Integer,Map<String,String>>();
        var logins = new HashMap<String,Integer>();
        var emails = new HashMap<String,Integer>();
        for (var row : rows) {
            var cells = cells(row);
            if (source.put(row.rowNumber(), cells) != null) throw conflict();
            String login = value(cells, "loginName");
            String email = value(cells, "email").toLowerCase(Locale.ROOT);
            cells.put("loginName", login);
            cells.put("email", email);
            cells.put("displayName", value(cells, "displayName"));
            if (!login.isEmpty()) logins.merge(login, 1, Integer::sum);
            if (!email.isEmpty()) emails.merge(email, 1, Integer::sum);
        }
        var usedLogins = mapper.existingLogins(logins.keySet());
        var usedEmails = mapper.existingEmails(emails.keySet());
        var result = new ArrayList<Row>();
        var commands = new HashMap<Integer,AdminAccountCommand>();
        boolean duplicate = false;
        for (var row : rows) {
            var cells = source.get(row.rowNumber());
            var errors = new ArrayList<String>();
            var warnings = new ArrayList<String>();
            String login = cells.get("loginName");
            String email = cells.get("email");
            if (usedLogins.contains(login)) errors.add("登录名已存在");
            if (usedEmails.contains(email)) errors.add("邮箱已存在");
            if (logins.getOrDefault(login, 0) > 1) errors.add("批次内登录名重复");
            if (emails.getOrDefault(email, 0) > 1) errors.add("批次内邮箱重复");
            duplicate |= !errors.isEmpty();
            try {
                var command = AccountImportRules.parse(cells, directory.provinces(), directory.cities(), requireEmail);
                if (command.provinceId() == null && (!value(cells,"province").isEmpty() || !value(cells,"city").isEmpty())) {
                    warnings.add("全国性或接口人角色无需省市，已忽略并清空所属省分和地市");
                    cells.put("province", "");
                    cells.put("city", "");
                } else if (command.provinceId() == null && row.warnings() != null) warnings.addAll(row.warnings());
                if (errors.isEmpty()) commands.put(row.rowNumber(), command);
            } catch (IllegalArgumentException failure) {
                errors.add(failure.getMessage());
            }
            result.add(new Row(row.rowNumber(), errors.isEmpty() ? "READY" : "FAILED", encode(errors),
                    null, encode(cells), row.revisionNo(), null, warnings));
        }
        return new Checked(new Batch(batch, "PREVIEWED", rows.size(), commands.size(),
                rows.size() - commands.size(), 0, 0, null, result), commands, duplicate);
    }

    // 所有继承的通用确认重载最终都经过此入口，不能绕过密码及管理锁。
    @Override public Batch confirm(UUID actor, UUID batch, List<Integer> selection, ConfirmOptions options) {
        throw invalid("请通过账号导入确认接口设置初始密码");
    }

    @Override protected UUID create(UUID actor, Map<String,String> cells) {
        throw invalid("不支持无密码创建账号");
    }

    public Batch confirmAccounts(UUID actor, UUID batch, Confirm request) {
        admin.lockAdministrator(actor);
        if (request == null || !IdentityProfileService.validPassword(request.initialPassword()))
            throw invalid("初始密码须为 6～128 个字符且不能全为空白");
        var stored = lockSelection(actor, batch, request.selectedRowNumbers());
        var original = stored.task().batch();
        var selected = Set.copyOf(request.selectedRowNumbers());
        var checked = check(actor, batch, original.rows().stream()
                .filter(row -> selected.contains(row.rowNumber())).toList());
        if (checked.duplicate()) throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        if (checked.commands().size() != selected.size())
            throw invalid("选中行的角色、组织或必填信息不合法，请重新预检");
        var result = new ArrayList<Row>();
        for (var row : original.rows()) {
            var command = checked.commands().get(row.rowNumber());
            UUID id = command == null ? null : insert(actor, batch, admin.validateImport(command), request.initialPassword());
            result.add(new Row(row.rowNumber(), id == null ? "SKIPPED" : "IMPORTED",
                    row.errorsJson(), id, row.sourceCellsJson(), row.revisionNo(), null, row.warnings()));
        }
        return complete(actor, stored, original, result);
    }

    private UUID insert(UUID actor, UUID batch, AdminAccountCommand command, String password) {
        var user = UserAccountEntity.create(command.loginName(), command.displayName(), passwords.encode(password));
        user.updateAdministration(command.loginName(), command.displayName(), command.email(),
                command.provinceId(), command.cityId());
        try {
            mapper.insert(user, command.roleCodes());
        } catch (DataIntegrityViolationException failure) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        }
        audit.record(actor, "IDENTITY_ACCOUNT", user.id(), "IDENTITY_ACCOUNT_CREATED",
                Map.of("batchId", batch, "roles", command.roleCodes(), "enabled", true));
        return user.id();
    }

    private record Invalid(String message) implements ErrorCode {
        public String title() { return "账号导入失败"; }
        public String code() { return "IDENTITY_IMPORT_INVALID"; }
        public HttpStatus status() { return HttpStatus.BAD_REQUEST; }
    }

    @Override protected BusinessException invalid(String message) { return new BusinessException(new Invalid(message)); }
    @Override protected BusinessException conflict() { return new BusinessException(CommonErrorCode.CONFLICT); }
}
