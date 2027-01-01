-- AC-06：迁移先完成存量置空（见 04），此处仅列增量 DDL。NULL 仍合法。
ALTER TABLE project_project
    DROP CHECK ck_opportunity_product,
    ADD CONSTRAINT ck_opportunity_product CHECK (
        industry_product IS NULL OR industry_product IN (
            '能源版', '化工版', '电子版', '轻工版', '矿山版', '汽车版', '装备版', '其他'
        )
    );
