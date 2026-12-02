-- 删除草稿保留原合同、申请、附件历史及审计；只有未删除的记录占用合同编号。
ALTER TABLE capability_agent_review
    ADD COLUMN deleted_at DATETIME(6),
    ADD COLUMN deleted_by BINARY(16),
    ADD COLUMN active_contract_no VARCHAR(255) COLLATE utf8mb4_0900_bin
        GENERATED ALWAYS AS (CASE WHEN deleted_at IS NULL THEN contract_no ELSE NULL END) STORED,
    DROP INDEX uk_agent_review_contract,
    ADD UNIQUE KEY uk_agent_review_contract(active_contract_no);
