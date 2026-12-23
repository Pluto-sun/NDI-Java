ALTER TABLE project_approval_request ADD COLUMN conversion_payload JSON NULL;

-- 两条审批链共用在途编号；不为商机转签创建第六组审批单。
CREATE TABLE formal_pending_reference (
    ref_type VARCHAR(12) NOT NULL,
    ref_no VARCHAR(100) NOT NULL,
    approval_id BINARY(16) NOT NULL,
    PRIMARY KEY (ref_type, ref_no),
    KEY ix_pending_reference_owner (approval_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO formal_pending_reference (ref_type, ref_no, approval_id)
SELECT ref_type, ref_no, approval_id FROM formal_approval_item WHERE pending_key=1;
