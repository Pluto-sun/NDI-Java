-- Revenue region scope: add normalized city_id, STORED generated recognized_province_id,
-- composite scope indexes, and idempotent historical city_id backfill matching ProvinceCityMatcher.
ALTER TABLE revenue_entry
    ADD COLUMN city_id BINARY(16) NULL AFTER province_id,
    ADD COLUMN recognized_province_id BINARY(16) GENERATED ALWAYS AS (
        UUID_TO_BIN(NULLIF(JSON_VALUE(recognition, '$.integratedProvinceId'), ''))
    ) STORED AFTER recognition,
    ADD INDEX ix_revenue_province_city_active (province_id, city_id, active_key),
    ADD INDEX ix_revenue_recognized_province_active (recognized_province_id, active_key),
    ADD CONSTRAINT fk_revenue_city FOREIGN KEY (city_id) REFERENCES organization_city (id);

WITH city_catalog AS (
    SELECT
        c.id AS city_id,
        c.province_id,
        c.city_name,
        CASE
            WHEN CHAR_LENGTH(REGEXP_REPLACE(
                c.city_name,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )) >= 2 THEN REGEXP_REPLACE(
                c.city_name,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )
            ELSE c.city_name
        END AS city_short
    FROM organization_city c
    WHERE c.enabled = 1
),
province_catalog AS (
    SELECT
        p.id AS province_id,
        p.province_name,
        CASE
            WHEN CHAR_LENGTH(REGEXP_REPLACE(
                p.province_name,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$',
                ''
            )) >= 2 THEN REGEXP_REPLACE(
                p.province_name,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$',
                ''
            )
            ELSE p.province_name
        END AS province_short
    FROM organization_province p
    WHERE p.enabled = 1
),
raw_entries AS (
    SELECT
        e.id AS entry_id,
        e.province_id,
        REGEXP_REPLACE(
            COALESCE(JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."地市/组织名称"')), ''),
            '^[[:space:]　]+|[[:space:]　]+$',
            ''
        ) AS raw_city
    FROM revenue_entry e
    WHERE e.specific_organization = FALSE
      AND e.province_id IS NOT NULL
      AND JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."地市/组织名称"')) <> 'NULL'
),
filtered_entries AS (
    SELECT
        r.entry_id,
        r.province_id,
        r.raw_city,
        CASE
            WHEN CHAR_LENGTH(REGEXP_REPLACE(
                r.raw_city,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )) >= 2 THEN REGEXP_REPLACE(
                r.raw_city,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )
            ELSE r.raw_city
        END AS input_short,
        REGEXP_REPLACE(r.raw_city, '[[:space:]　]+', '') AS compact,
        p.province_name,
        p.province_short
    FROM raw_entries r
    JOIN province_catalog p ON p.province_id = r.province_id
    WHERE r.raw_city <> ''
      AND NOT REGEXP_LIKE(r.raw_city, '^([-–—－]+|[Nn]/[Aa])$', 'c')
      AND r.raw_city NOT IN ('具体组织', '本部', '省本部', '省公司', '省分公司')
      AND NOT REGEXP_LIKE(r.raw_city, '(省本部|省公司|省分公司)$')
),
stage1_entries AS (
    SELECT
        f.*,
        REGEXP_REPLACE(
            REGEXP_REPLACE(f.compact, '^(中国联合网络通信有限公司|中国联通|联通)+', ''),
            '(市级分公司|地市分公司|市分公司|地市公司|省分公司|分公司|市公司|公司|中国联通|联通|本部|办事处|营业部)+$',
            ''
        ) AS org_only,
        REGEXP_REPLACE(f.compact, '^(中国联合网络通信有限公司|中国联通|联通)+', '') AS no_org_prefix
    FROM filtered_entries f
),
stage2_entries AS (
    SELECT
        s.*,
        CASE
            WHEN CHAR_LENGTH(REGEXP_REPLACE(
                s.org_only,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )) >= 2 THEN REGEXP_REPLACE(
                s.org_only,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )
            ELSE s.org_only
        END AS org_only_short,
        REGEXP_REPLACE(
            REGEXP_REPLACE(
                CASE
                    WHEN LEFT(s.no_org_prefix, CHAR_LENGTH(s.province_name)) = s.province_name
                        THEN SUBSTRING(s.no_org_prefix, CHAR_LENGTH(s.province_name) + 1)
                    WHEN CHAR_LENGTH(s.province_short) >= 2
                         AND LEFT(s.no_org_prefix, CHAR_LENGTH(s.province_short)) = s.province_short
                         AND SUBSTRING(s.no_org_prefix, CHAR_LENGTH(s.province_short) + 1, 1) <> '市'
                        THEN SUBSTRING(s.no_org_prefix, CHAR_LENGTH(s.province_short) + 1)
                    ELSE s.no_org_prefix
                END,
                '^(中国联合网络通信有限公司|中国联通|联通)+',
                ''
            ),
            '(市级分公司|地市分公司|市分公司|地市公司|省分公司|分公司|市公司|公司|中国联通|联通|本部|办事处|营业部)+$',
            ''
        ) AS prov_stripped
    FROM stage1_entries s
),
cleaned_entries AS (
    SELECT
        s.*,
        CASE
            WHEN CHAR_LENGTH(REGEXP_REPLACE(
                s.prov_stripped,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )) >= 2 THEN REGEXP_REPLACE(
                s.prov_stripped,
                '(特别行政区|维吾尔自治区|壮族自治区|回族自治区|土家族苗族自治县|苗族土家族自治县|自治区|自治州|自治市|自治县|自治旗|地区|林区|新区|省|市|盟|区|县|旗)$',
                ''
            )
            ELSE s.prov_stripped
        END AS prov_stripped_short
    FROM stage2_entries s
),
tier_matches AS (
    SELECT e.entry_id, 1 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id AND c.city_name = e.raw_city
    UNION ALL
    SELECT e.entry_id, 2 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id
        AND (c.city_short = e.raw_city OR c.city_short = e.input_short)
    UNION ALL
    SELECT e.entry_id, 3 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id
        AND e.org_only <> '' AND c.city_name = e.org_only
    UNION ALL
    SELECT e.entry_id, 4 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id
        AND e.org_only <> ''
        AND e.org_only <> e.province_name
        AND e.org_only <> e.province_short
        AND (c.city_short = e.org_only OR c.city_short = e.org_only_short)
    UNION ALL
    SELECT e.entry_id, 5 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id
        AND e.prov_stripped <> '' AND c.city_name = e.prov_stripped
    UNION ALL
    SELECT e.entry_id, 6 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id
        AND e.prov_stripped <> '' AND (c.city_short = e.prov_stripped OR c.city_short = e.prov_stripped_short)
    UNION ALL
    SELECT e.entry_id, 7 AS tier, c.city_id
    FROM cleaned_entries e
    JOIN city_catalog c ON c.province_id = e.province_id
        AND e.prov_stripped <> '' AND CHAR_LENGTH(c.city_short) >= 2
        AND INSTR(e.prov_stripped, c.city_short) > 0
),
tier_counts AS (
    SELECT
        entry_id,
        tier,
        COUNT(DISTINCT city_id) AS match_count,
        MIN(city_id) AS matched_city_id
    FROM tier_matches
    GROUP BY entry_id, tier
),
top_tier AS (
    SELECT entry_id, MIN(tier) AS best_tier
    FROM tier_counts
    GROUP BY entry_id
),
resolved AS (
    SELECT
        tc.entry_id,
        IF(tc.match_count = 1, tc.matched_city_id, NULL) AS city_id
    FROM tier_counts tc
    JOIN top_tier tt ON tt.entry_id = tc.entry_id AND tt.best_tier = tc.tier
)
UPDATE revenue_entry e
LEFT JOIN resolved r ON r.entry_id = e.id
SET e.city_id = CASE
    WHEN e.specific_organization = FALSE AND e.province_id IS NOT NULL THEN r.city_id
    ELSE NULL
END
WHERE NOT (
    e.city_id <=> CASE
        WHEN e.specific_organization = FALSE AND e.province_id IS NOT NULL THEN r.city_id
        ELSE NULL
    END
);
