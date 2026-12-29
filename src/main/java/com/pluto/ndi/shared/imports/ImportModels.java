package com.pluto.ndi.shared.imports;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.pluto.ndi.shared.excel.ExcelWorkbook;

import java.time.Instant;
import java.util.*;

/** 三步导入的公共数据协议，业务字段与查重策略由模块提供。 */
public class ImportModels {
    protected ImportModels() {}

    public record Rule(String name, String requirement, String hint) {}

    public record Configuration(
            String sheetName, Integer headerRowNo, Map<String, String> fieldMapping) {}

    public record RealSnapshotConflict(
            String month, long existingRecordCount, String existingTotalAmount) {}

    public record Row(
            int rowNumber,
            String status,
            String errorsJson,
            UUID recordId,
            String sourceCellsJson,
            long revisionNo,
            Object nameReview,
            @JsonInclude(JsonInclude.Include.NON_EMPTY) List<String> warnings) {
        public Row(int rowNumber, String status, String errorsJson, UUID recordId,
                String sourceCellsJson, long revisionNo, Object nameReview) {
            this(rowNumber, status, errorsJson, recordId, sourceCellsJson, revisionNo, nameReview, null);
        }
    }

    public record Batch(
            UUID batchId,
            String status,
            int totalRows,
            int validRows,
            int failedRows,
            int skippedRows,
            int importedRows,
            Instant confirmedAt,
            List<Row> rows,
            @JsonInclude(JsonInclude.Include.NON_NULL)
            List<RealSnapshotConflict> realSnapshotConflicts) {
        public Batch(
                UUID batchId,
                String status,
                int totalRows,
                int validRows,
                int failedRows,
                int skippedRows,
                int importedRows,
                Instant confirmedAt,
                List<Row> rows) {
            this(batchId, status, totalRows, validRows, failedRows, skippedRows, importedRows,
                    confirmedAt, rows, null);
        }

        public Batch withRealSnapshotConflicts(List<RealSnapshotConflict> conflicts) {
            return new Batch(batchId, status, totalRows, validRows, failedRows, skippedRows,
                    importedRows, confirmedAt, rows, conflicts);
        }
    }

    public record Task(
            UUID id,
            long version,
            int step,
            String fileName,
            ExcelWorkbook.Inspection inspection,
            Configuration configuration,
            List<Integer> selectedRows,
            Batch batch,
            Instant updatedAt,
            List<Rule> fieldRules) {
        public Task withFieldRules(List<Rule> rules) {
            return new Task(id, version, step, fileName, inspection, configuration,
                    selectedRows, batch, updatedAt, rules);
        }

        public Task withBatch(Batch nextBatch) {
            return new Task(id, version, step, fileName, inspection, configuration,
                    selectedRows, nextBatch, updatedAt, fieldRules);
        }
    }
}
