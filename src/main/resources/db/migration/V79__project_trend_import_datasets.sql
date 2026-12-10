-- 文件补录仅供趋势使用，与全部既有真实项目快照隔离。旧版本保留用于审计。
CREATE TABLE project_trend_import_dataset (
    id BINARY(16) PRIMARY KEY,
    month_start DATE NOT NULL,
    revision_no INT NOT NULL,
    source_kind VARCHAR(32) NOT NULL DEFAULT 'IMPORTED_SUPPLEMENT',
    source_batch_id BINARY(16) NOT NULL,
    imported_by BINARY(16) NOT NULL,
    imported_at TIMESTAMP(6) NOT NULL,
    row_count INT NOT NULL DEFAULT 0,
    total_amount DECIMAL(24,2) NOT NULL DEFAULT 0,
    complete BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE KEY uk_trend_import_revision (month_start, revision_no),
    CONSTRAINT ck_trend_import_source CHECK (source_kind = 'IMPORTED_SUPPLEMENT')
);
CREATE TABLE project_trend_import_month (
    month_start DATE PRIMARY KEY,
    dataset_id BINARY(16) NOT NULL,
    FOREIGN KEY (dataset_id) REFERENCES project_trend_import_dataset(id)
);
CREATE TABLE project_trend_import_metric (
    dataset_id BINARY(16) NOT NULL,
    province_id BINARY(16) NOT NULL,
    city_id BINARY(16) NOT NULL,
    stage_code VARCHAR(32) NOT NULL,
    product_code VARCHAR(32) NOT NULL,
    project_count INT NOT NULL,
    amount DECIMAL(24,2) NOT NULL,
    PRIMARY KEY (dataset_id, province_id, city_id, stage_code, product_code),
    FOREIGN KEY (dataset_id) REFERENCES project_trend_import_dataset(id)
);
