-- 执行前须获批准、暂停商机写入，按 id 备份受影响行的原值。DDL 隐式提交。
-- 回退时先恢复旧 CHECK，再按备份核对并恢复对应行。
UPDATE project_project SET industry_product = NULL WHERE industry_product = '钢铁版';

ALTER TABLE project_project
    DROP CHECK ck_opportunity_product,
    ADD CONSTRAINT ck_opportunity_product CHECK (
        industry_product IS NULL OR industry_product IN (
            '能源版', '化工版', '电子版', '轻工版', '矿山版', '汽车版', '装备版', '其他'
        )
    );
