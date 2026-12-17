ALTER TABLE project_project ADD COLUMN co_creation_benchmark BOOLEAN NOT NULL DEFAULT FALSE;

-- Keep three-character keys and every historical dictionary row for snapshot references.
UPDATE project_industry_reference SET enabled = FALSE;
INSERT INTO project_industry_reference
    (industry_code, industry_name, section_code, display_order, standard_version, enabled) VALUES
    ('P01', '能源', 'P', 1, 'PROJECT-9', TRUE),
    ('P02', '化工', 'P', 2, 'PROJECT-9', TRUE),
    ('P03', '电子', 'P', 3, 'PROJECT-9', TRUE),
    ('P04', '轻工', 'P', 4, 'PROJECT-9', TRUE),
    ('P05', '矿山', 'P', 5, 'PROJECT-9', TRUE),
    ('P06', '汽车', 'P', 6, 'PROJECT-9', TRUE),
    ('P07', '装备', 'P', 7, 'PROJECT-9', TRUE),
    ('P08', '钢铁', 'P', 8, 'PROJECT-9', TRUE),
    ('P09', '其他', 'P', 9, 'PROJECT-9', TRUE);
UPDATE project_project SET industry_code = 'P09';
