-- V85，保留 16 位整数。来源、审批、历史 JSON 已使用字符串，无须重写旧负载。
ALTER TABLE revenue_entry
 MODIFY clause_amount DECIMAL(31,15) NULL,
 MODIFY source_amount DECIMAL(31,15) NULL,
 MODIFY recognized_amount DECIMAL(31,15) NULL;
