ALTER TABLE formal_project ADD KEY ix_formal_merged_by (merged_by_id);
ALTER TABLE formal_project DROP INDEX uk_formal_merged_by;
