-- 网络化台账不参与业务唯一性约束；其他分类继续使用原七字段唯一键及软删除口径。
ALTER TABLE revenue_entry
    ADD COLUMN business_unique_active_key TINYINT GENERATED ALWAYS AS (
        CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(source_fields, '$."三化分类"')) = '网络化'
            THEN NULL ELSE active_key END
    ) STORED,
    DROP INDEX uk_revenue_business,
    ADD UNIQUE KEY uk_revenue_business
        (account_month, contract_number_key, clause_number_key, business_number_hash,
         natural_customer_name_hash, product_code_hash, fee_month_key, business_unique_active_key);
