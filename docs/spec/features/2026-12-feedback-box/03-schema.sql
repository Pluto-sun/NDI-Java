-- V7__system_feedback.sql，基于 main V6。落地前若版本被占用，顺延并同步本文。
-- 首次上传时预留本人记录，submitted_at 为空仅供上传，正式提交才写正文并进入台账。
CREATE TABLE system_feedback (
    id BINARY(16) NOT NULL,
    category VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
    content VARCHAR(2000) NULL,
    page_path VARCHAR(255) NULL,
    user_agent VARCHAR(512) NULL,
    submitted_at TIMESTAMP(6) NULL,
    status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
    admin_reply VARCHAR(1000) NULL,
    handled_by BINARY(16) NULL,
    handled_at TIMESTAMP(6) NULL,
    created_by BINARY(16) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_by BINARY(16) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    deleted_at TIMESTAMP(6) NULL,
    active_key TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) STORED,
    version_no BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    CONSTRAINT ck_feedback_category CHECK (category IN ('BUG','SUGGESTION')),
    CONSTRAINT ck_feedback_submission CHECK (
        (submitted_at IS NULL AND category IS NULL AND content IS NULL)
        OR (submitted_at IS NOT NULL AND category IS NOT NULL AND content IS NOT NULL
            AND CHAR_LENGTH(TRIM(content)) BETWEEN 5 AND 2000)
    ),
    CONSTRAINT ck_feedback_status CHECK (status IN ('EVALUATING','ADOPTED','RESOLVED','REJECTED')),
    KEY ix_feedback_mine (created_by, deleted_at, submitted_at DESC, id DESC),
    KEY ix_feedback_admin (deleted_at, submitted_at DESC, id DESC),
    KEY ix_feedback_status (deleted_at, status, submitted_at DESC, id DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
