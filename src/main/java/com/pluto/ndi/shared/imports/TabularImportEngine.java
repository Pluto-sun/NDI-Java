package com.pluto.ndi.shared.imports;


import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.excel.ImportCellValues;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;

import org.slf4j.LoggerFactory;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;

import java.time.*;
import java.util.*;
import java.util.function.Predicate;

@Transactional
public abstract class TabularImportEngine<C> {
    private final ImportTaskStore tasks;
    private final ImportSourceStore files;
    private final ObjectMapper json;
    private final Clock clock;
    private final AuditWriter audit;
    private final String module;

    protected TabularImportEngine(
            ImportTaskStore tasks,
            ImportSourceStore files,
            ObjectMapper json,
            Clock clock,
            AuditWriter audit,
            String module) {
        this.tasks = tasks;
        this.files = files;
        this.json = json;
        this.clock = clock;
        this.audit = audit;
        this.module = module;
    }

    protected abstract void authorize(UUID actor);

    protected abstract List<String> fields();

    protected abstract List<Rule> rules();

    protected abstract List<String> missing(Map<String, String> mapping);

    protected abstract C validate(UUID actor, Map<String, String> cells);

    protected java.util.function.Function<Map<String, String>, C> batchValidator(UUID actor) {
        return cells -> validate(actor, cells);
    }

    protected UUID createValidated(UUID actor, Map<String, String> cells, C command) {
        return create(actor, cells);
    }

    /** 仅恢复已完整解析的唯一键，不补造失败的业务值。 */
    protected C duplicateCandidate(UUID actor, Map<String, String> cells) { return null; }

    protected List<String> independentErrors(UUID actor, Map<String, String> cells) {
        return rules().stream().filter(rule -> "REQUIRED".equals(rule.requirement())
                && Objects.toString(cells.get(rule.name()), "").isBlank())
                .map(rule -> rule.name() + "必填").toList();
    }

    protected abstract Object duplicateKey(C value);

    protected String fileDuplicateMessage() { return "与文件内前序记录重复：业务唯一键相同"; }

    protected String existingDuplicateMessage() { return "系统内已存在相同业务唯一键的记录"; }

    protected String confirmationFailureMessage(boolean existingDuplicate) {
        return "所选行已不满足导入条件，请重新预检";
    }

    protected boolean duplicate(C value) {
        return false;
    }

    protected Set<C> existingDuplicates(List<C> values) {
        var existing = new HashSet<C>();
        for (var value : values)
            if (duplicate(value)) existing.add(value);
        return existing;
    }

    /** 返回空值表示目标已存在且内容相同，无需写入。 */
    protected abstract UUID create(UUID actor, Map<String, String> cells);

    protected abstract BusinessException invalid(String message);

    protected abstract BusinessException conflict();

    protected Predicate<String> sourceHeaders() {
        return ExcelWorkbook.INCLUDE_ALL_HEADERS;
    }

    protected ExcelWorkbook.Inspection inspect(String fileName, byte[] data) throws java.io.IOException {
        return ExcelWorkbook.inspect(fileName, data, fields(), sourceHeaders());
    }

    protected List<ExcelWorkbook.Line> read(byte[] bytes, Configuration config)
            throws java.io.IOException {
        return ExcelWorkbook.read(
                bytes, config.sheetName(), config.headerRowNo(), config.fieldMapping(), fields(), Set.of(), sourceHeaders());
    }

    @Transactional
    public Task current(UUID actor) {
        authorize(actor);
        // 暂存任务恢复时使用当前字段说明，与服务端映射校验保持一致。
        return restored(actor)
                .map(stored -> {
                    var task = stored.task().withFieldRules(rules());
                    if (task.batch() != null && "PREVIEWED".equals(task.batch().status())) {
                        return task.withBatch(enrichPreviewBatch(actor, task.batch()));
                    }
                    return task;
                })
                .orElse(null);
    }

    public Task upload(UUID actor, String fileName, byte[] data, Long version, UUID expected) {
        authorize(actor);
        tasks.lock(actor);
        var old = tasks.find(actor);
        if (old.isPresent()
                        && (old.get().task().step() != 1
                                || version == null
                                || expected == null
                                || version != old.get().task().version()
                                || !expected.equals(old.get().task().id()))
                || old.isEmpty() && (version != null || expected != null)) throw conflict();
        if (fileName == null || !fileName.toLowerCase(Locale.ROOT).endsWith(".xlsx"))
            throw invalid("请选择 .xlsx 文件");
        try {
            var inspection = inspect(fileName, data);
            var id = UUID.randomUUID();
            var stored = files.storeFor(module, id, data);
            cleanup(stored.bucket(), stored.objectKey(), false);
            var task =
                    new Task(
                            id,
                            0,
                            1,
                            fileName,
                            inspection,
                            new Configuration(null, null, Map.of()),
                            null,
                            null,
                            Instant.now(clock),
                            rules());
            old.ifPresent(previous -> cleanup(previous.bucket(), previous.key(), true));
            tasks.save(
                    actor,
                    new ImportTaskStore.Stored(
                            task, stored.bucket(), stored.objectKey(), data.length, sha(data)));
            audit.record(actor, module, id, "IMPORT_TASK_UPLOADED", Map.of());
            return task;
        } catch (java.io.IOException | IllegalArgumentException failure) {
            throw invalid("无法读取工作簿：" + failure.getMessage());
        }
    }

    public Task save(
            UUID actor,
            UUID id,
            long version,
            int step,
            Configuration config,
            List<Integer> selected) {
        authorize(actor);
        tasks.lock(actor);
        var stored = require(actor, id, version);
        var old = stored.task();
        if (!ImportWorkflow.validStep(old.step(), step)
                || config == null
                || config.fieldMapping() == null
                || config.fieldMapping().size() > 64) throw conflict();
        Batch batch = old.batch();
        if (step == 3 && old.step() == 2) {
            var missing = missing(config.fieldMapping());
            if (!missing.isEmpty()) throw invalid("请先映射必填字段：" + String.join("、", missing));
            try {
                var lines = read(readSource(stored), config);
                batch =
                        validateRows(
                                actor,
                                UUID.randomUUID(),
                                lines.stream()
                                        .map(
                                                line ->
                                                        new Row(
                                                                line.number(),
                                                                "",
                                                                "[]",
                                                                null,
                                                                encode(line.cells()),
                                                                0,
                                                                null))
                                        .toList());
                selected = null;
            } catch (java.io.IOException | IllegalArgumentException failure) {
                throw invalid("预检失败：" + failure.getMessage());
            }
        }
        if (step == 3 && batch == null) throw conflict();
        if (!ImportWorkflow.validSelection(selected)) throw invalid("选中行无效");
        var next =
                new Task(
                        old.id(),
                        old.version() + 1,
                        step,
                        old.fileName(),
                        old.inspection(),
                        config,
                        selected,
                        batch,
                        Instant.now(clock),
                        rules());
        tasks.save(actor, with(stored, next));
        if (step != 3) audit.record(actor, module, next.id(), "IMPORT_TASK_UPDATED", Map.of("step", step));
        return next;
    }

    public void discard(UUID actor, UUID id, long version) {
        authorize(actor);
        tasks.lock(actor);
        var stored = require(actor, id, version);
        tasks.delete(actor);
        cleanup(stored.bucket(), stored.key(), true);
        audit.record(actor, module, id, "IMPORT_DISCARDED", Map.of());
    }

    protected Set<String> excludedFailureColumns() { return Set.of(); }

    protected boolean preserveRawNumbers() { return false; }

    public byte[] originalFailedRows(UUID actor, UUID batch) throws java.io.IOException {
        authorize(actor);
        var stored = batchTask(actor, batch);
        var task = stored.task();
        if (task.step() != 3 || !"PREVIEWED".equals(task.batch().status())) throw conflict();
        var failures = new LinkedHashMap<Integer, List<String>>();
        for (var row : task.batch().rows()) {
            if ("FAILED".equals(row.status()))
                failures.put(row.rowNumber(), ImportWorkflow.failureReasons(json, row.errorsJson()));
        }
        if (failures.isEmpty()) throw invalid("当前没有预检失败的数据");
        if (failures.containsValue(List.of())) {
            Batch recalculated;
            try {
                recalculated = validateRows(actor, batch, task.batch().rows());
            } catch (IllegalStateException failure) {
                throw invalid("旧任务缺少可用的失败原因，请重新预检后导出");
            }
            for (var row : recalculated.rows()) {
                if (List.of().equals(failures.get(row.rowNumber())))
                    failures.put(row.rowNumber(), ImportWorkflow.failureReasons(json, row.errorsJson()));
            }
            if (failures.containsValue(List.of()))
                throw invalid("旧任务缺少可用的失败原因，请重新预检后导出");
        }
        var config = task.configuration();
        var bytes = ExcelWorkbook.originalRows(readSource(stored), config.sheetName(), config.headerRowNo(), failures, List.of(), preserveRawNumbers(), excludedFailureColumns());
        audit.record(actor, module, batch, "FAILED_ROWS_EXPORTED", Map.of("count", failures.size()));
        return bytes;
    }

    private byte[] readSource(ImportTaskStore.Stored stored) {
        var data = files.read(stored.bucket(), stored.key());
        if (data.length != stored.size() || !sha(data).equals(stored.sha()))
            throw invalid("源文件完整性校验失败");
        return data;
    }

    public Batch batch(UUID actor, UUID batch) {
        authorize(actor);
        var current = batchTask(actor, batch).task().batch();
        return "PREVIEWED".equals(current.status()) ? enrichPreviewBatch(actor, current) : current;
    }

    protected boolean ignoreRevisionField(String field) { return false; }

    protected boolean canReviseField(Configuration config, String field) {
        return fields().contains(field);
    }

    public Batch revise(
            UUID actor, UUID batch, int rowNo, long revision, Map<String, String> changes) {
        authorize(actor);
        tasks.lock(actor);
        var stored = batchTask(actor, batch);
        var old = stored.task();
        if (changes == null
                || changes.isEmpty()
                || changes.entrySet().stream().anyMatch(change -> !ignoreRevisionField(change.getKey())
                        && (!canReviseField(old.configuration(), change.getKey())
                        || change.getValue() == null || change.getValue().length() > 5000)))
            throw invalid("修正字段无效");
        var rows = new ArrayList<Row>();
        boolean found = false;
        for (var row : old.batch().rows()) {
            if (row.rowNumber() != rowNo) {
                rows.add(row);
                continue;
            }
            if (row.revisionNo() != revision) throw conflict();
            found = true;
            var cells = cells(row);
            changes.forEach((field, value) -> {
                if (!ignoreRevisionField(field)) cells.put(field, ImportCellValues.text(field, value));
            });
            rows.add(new Row(rowNo, "", "[]", null, encode(cells), revision + 1, null));
        }
        if (!found) throw conflict();
        var nextBatch = validateRows(actor, batch, rows);
        tasks.save(
                actor,
                with(
                        stored,
                        new Task(
                                old.id(),
                                old.version(),
                                old.step(),
                                old.fileName(),
                                old.inspection(),
                                old.configuration(),
                                old.selectedRows(),
                                nextBatch,
                                Instant.now(clock),
                                rules())));
        audit.record(actor, module, batch, "IMPORT_ROW_UPDATED", Map.of());
        return nextBatch;
    }

    protected UUID createValidated(UUID actor, Map<String, String> cells, C command, UUID approver) {
        return createValidated(actor, cells, command);
    }

    public record ConfirmOptions(
            UUID approverId, boolean overwriteConfirmed, List<String> overwriteMonths) {
        public static ConfirmOptions of(UUID approverId) {
            return new ConfirmOptions(approverId, false, List.of());
        }
    }

    /** 预检批次增强钩子（如历史快照覆盖冲突摘要）。 */
    protected Batch enrichPreviewBatch(UUID actor, Batch batch) {
        return batch;
    }

    /** 按月等整组替换的业务可在公共事务内校验并建立新版本。 */
    protected Object beforeConfirm(
            UUID actor, UUID batch, List<Row> rows, Set<Integer> selected, ConfirmOptions options) {
        return null;
    }

    protected Map<String, ?> afterConfirm(
            UUID actor,
            UUID batch,
            List<Row> rows,
            Set<Integer> selected,
            ConfirmOptions options,
            Object confirmContext) { return Map.of(); }

    protected UUID createValidated(UUID actor, UUID batch, Map<String, String> cells, C command, UUID approver) {
        return createValidated(actor, cells, command, approver);
    }

    public Batch confirm(UUID actor, UUID batch, List<Integer> selection) {
        return confirm(actor, batch, selection, ConfirmOptions.of(null));
    }

    public Batch confirm(UUID actor, UUID batch, List<Integer> selection, UUID approver) {
        return confirm(actor, batch, selection, ConfirmOptions.of(approver));
    }

    public Batch confirm(UUID actor, UUID batch, List<Integer> selection, ConfirmOptions options) {
        authorize(actor);
        var confirmOptions = options == null ? ConfirmOptions.of(null) : options;
        tasks.lock(actor);
        var stored = batchTask(actor, batch);
        var old = stored.task();
        if (old.step() != 3
                || selection == null
                || selection.isEmpty()
                || selection.size() > com.pluto.ndi.shared.excel.ExcelImportLimits.MAX_ROWS
                || new HashSet<>(selection).size() != selection.size())
            throw invalid("请至少选择一条通过预检的记录");
        // 确认时重查范围和库内重复；所有选中行在同一事务完成，避免一项任务产生可续导的半成品。
        var checked = checkRows(actor, batch, old.batch().rows());
        var fresh = checked.batch();
        var byNumber = new HashMap<Integer, Row>();
        fresh.rows().forEach(row -> byNumber.put(row.rowNumber(), row));
        if (selection.stream()
                .anyMatch(
                        n -> !byNumber.containsKey(n) || !"READY".equals(byNumber.get(n).status())))
            throw invalid(confirmationFailureMessage(selection.stream()
                    .map(checked.commands()::get).filter(Objects::nonNull).anyMatch(checked.duplicates()::contains)));
        var selectedRows = Set.copyOf(selection);
        var confirmContext = beforeConfirm(actor, batch, fresh.rows(), selectedRows, confirmOptions);
        var result = new ArrayList<Row>();
        var effects = AuditWriter.aggregate(() -> {
            for (var row : fresh.rows()) {
                if (selectedRows.contains(row.rowNumber())) {
                    var recordId = createValidated(
                            actor, batch, cells(row), checked.commands().get(row.rowNumber()), confirmOptions.approverId());
                    result.add(
                            new Row(
                                    row.rowNumber(),
                                    recordId == null ? "SKIPPED" : "IMPORTED",
                                    "[]",
                                    recordId,
                                    row.sourceCellsJson(),
                                    row.revisionNo(),
                                    null));
                } else
                    result.add(
                            new Row(
                                    row.rowNumber(),
                                    "SKIPPED",
                                    row.errorsJson(),
                                    null,
                                    row.sourceCellsJson(),
                                    row.revisionNo(),
                                    null));
            }
        });
        var extra = new LinkedHashMap<String, Object>(afterConfirm(actor, batch, fresh.rows(), selectedRows, confirmOptions, confirmContext));
        extra.put("effects", effects);
        return complete(actor, stored, fresh, result, extra);
    }

    /** 调用方先取得业务管理锁。仅允许复核当前批次中已通过预检的选中行。 */
    protected final ImportTaskStore.Stored lockSelection(UUID actor, UUID batch, List<Integer> selection) {
        tasks.lock(actor);
        var stored = batchTask(actor, batch);
        var task = stored.task();
        if (task.step() != 3 || !"PREVIEWED".equals(task.batch().status())) throw conflict();
        if (selection == null || selection.isEmpty() || !ImportWorkflow.validSelection(selection))
            throw invalid("请选择不重复的有效行");
        var ready = new HashSet<Integer>();
        for (var row : task.batch().rows())
            if ("READY".equals(row.status())) ready.add(row.rowNumber());
        if (!ready.containsAll(selection)) throw invalid("只能选择已通过预检的行");
        return stored;
    }

    protected final Batch complete(UUID actor, ImportTaskStore.Stored stored, Batch fresh, List<Row> result) {
        return complete(actor, stored, fresh, result, Map.of());
    }

    private Batch complete(UUID actor, ImportTaskStore.Stored stored, Batch fresh, List<Row> result, Map<String, ?> extra) {
        var batch = fresh.batchId();
        int imported = (int) result.stream().filter(row -> "IMPORTED".equals(row.status())).count();
        var completed =
                new Batch(
                        batch,
                        "COMPLETED",
                        result.size(),
                        fresh.validRows(),
                        fresh.failedRows(),
                        result.size() - imported,
                        imported,
                        Instant.now(clock),
                        result);
        tasks.delete(actor);
        cleanup(stored.bucket(), stored.key(), true);
        audit.record(
                actor,
                module.toUpperCase(Locale.ROOT) + "_IMPORT",
                batch,
                module.toUpperCase(Locale.ROOT) + "_IMPORT_COMPLETED",
                Map.of(
                        "context", extra,
                        "importedRows",
                        imported,
                        "discardedRows",
                        result.size() - imported,
                        "batchId",
                        batch,
                        "records",
                        result.stream()
                                .filter(row -> "IMPORTED".equals(row.status()))
                                .limit(10)
                                .map(row -> Map.of("row", row.rowNumber(), "id", row.recordId()))
                                .toList()));
        return completed;
    }

    private record Validation<C>(Batch batch, Map<Integer, C> commands, Set<C> duplicates) {}

    protected Batch validateRows(UUID actor, UUID batch, List<Row> source) {
        return checkRows(actor, batch, source).batch();
    }

    private Validation<C> checkRows(UUID actor, UUID batch, List<Row> source) {
        var validator = batchValidator(actor);
        var result = new ArrayList<Row>();
        var seen = new HashSet<Object>();
        var commands = new HashMap<Integer, C>();
        var validationErrors = new HashMap<Integer, List<String>>();
        for (var row : source) {
            var errors = new ArrayList<String>(independentErrors(actor, cells(row)));
            try {
                var command = validator.apply(cells(row));
                var key = duplicateKey(command);
                if (key != null && !seen.add(key)) errors.add(fileDuplicateMessage());
                commands.put(row.rowNumber(), command);
            } catch (BusinessException | IllegalArgumentException e) {
                errors.addAll(Arrays.asList(e.getMessage().split("；")));
                var candidate = duplicateCandidate(actor, cells(row));
                if (candidate != null) {
                    var key = duplicateKey(candidate);
                    if (key != null && !seen.add(key)) errors.add(fileDuplicateMessage());
                    commands.put(row.rowNumber(), candidate);
                }
            }
            errors = new ArrayList<>(new LinkedHashSet<>(errors));
            validationErrors.put(row.rowNumber(), errors);
        }
        var duplicates = existingDuplicates(List.copyOf(commands.values()));
        int valid = 0;
        for (var row : source) {
            var errors = validationErrors.get(row.rowNumber());
            if (commands.containsKey(row.rowNumber()) && duplicates.contains(commands.get(row.rowNumber())))
                errors.add(existingDuplicateMessage());
            if (errors.isEmpty()) valid++;
            result.add(
                    new Row(
                            row.rowNumber(),
                            errors.isEmpty() ? "READY" : "FAILED",
                            encode(errors),
                            null,
                            row.sourceCellsJson(),
                            row.revisionNo(),
                            null));
        }
        var previewBatch = new Batch(
                batch,
                "PREVIEWED",
                result.size(),
                valid,
                result.size() - valid,
                0,
                0,
                null,
                result);
        return new Validation<>(enrichPreviewBatch(actor, previewBatch), commands, duplicates);
    }

    protected Task restoreTask(UUID actor, Task task) {
        return task;
    }

    private Optional<ImportTaskStore.Stored> restored(UUID actor) {
        return tasks.find(actor).map(stored -> with(stored, restoreTask(actor, stored.task())));
    }

    private ImportTaskStore.Stored require(UUID actor, UUID id, long version) {
        var stored = restored(actor).orElseThrow(this::conflict);
        if (!stored.task().id().equals(id) || stored.task().version() != version) throw conflict();
        return stored;
    }

    private ImportTaskStore.Stored batchTask(UUID actor, UUID batch) {
        var stored = restored(actor).orElseThrow(this::conflict);
        if (stored.task().batch() == null || !stored.task().batch().batchId().equals(batch))
            throw conflict();
        return stored;
    }

    private ImportTaskStore.Stored with(ImportTaskStore.Stored old, Task task) {
        return new ImportTaskStore.Stored(task, old.bucket(), old.key(), old.size(), old.sha());
    }

    protected final Map<String, String> cells(Row row) {
        try {
            return json.readValue(
                    row.sourceCellsJson(),
                    json.getTypeFactory()
                            .constructMapType(LinkedHashMap.class, String.class, String.class));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    protected final String encode(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String sha(byte[] bytes) {
        return ImportWorkflow.sha256(bytes);
    }

    private void cleanup(String bucket, String key, boolean afterCommit) {
        ImportFileLifecycle.release(
                files,
                bucket,
                key,
                afterCommit,
                failure ->
                        LoggerFactory.getLogger(TabularImportEngine.class)
                                .warn("导入源文件清理失败 {}", key, failure));
    }
}
