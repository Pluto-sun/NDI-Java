-- Extend the V1 key in one ALTER. The existing nullable discriminator still
-- exempts network and soft-deleted rows. Never rewrite historical source JSON.
ALTER TABLE revenue_entry
    ADD COLUMN product_name_hash BINARY(32) GENERATED ALWAYS AS (
        UNHEX(SHA2(
            CASE
                WHEN JSON_TYPE(source_fields->'$."产品名称"') = 'NULL' THEN ''
                -- Match RevenueFields' missing-value markers only, preserving case otherwise.
                WHEN REGEXP_LIKE(TRIM(source_fields->>'$."产品名称"'), '^([-–—－]+|[Nn]/[Aa])$', 'c') THEN ''
                ELSE COALESCE(TRIM(source_fields->>'$."产品名称"'), '')
            END, 256))
    ) STORED,
    DROP INDEX uk_revenue_business,
    ADD UNIQUE INDEX uk_revenue_business (
        fee_month_key, contract_number_key, clause_number_key, business_number_hash,
        natural_customer_name_hash, product_code_hash, product_name_hash, business_unique_active_key
    );
