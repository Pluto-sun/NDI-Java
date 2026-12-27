-- 与 findMergeRevenue 一致，沿有效别号追溯合并来源。无效账期只排除出年份统计。
WITH RECURSIVE refs(root_id, id, ref_type, ref_no) AS (
    SELECT id, id, ref_type, ref_no
    FROM formal_project
    WHERE active_key = 1 OR merged_by_id IS NOT NULL
    UNION DISTINCT
    SELECT r.root_id, a.source_id, 'CONTRACT', a.ref_no
    FROM refs r
    JOIN formal_ref_alias a ON a.owner_id = r.id AND a.active_key = 1
), distinct_years AS (
    SELECT DISTINCT r.root_id, CAST(LEFT(e.fee_month_key, 4) AS UNSIGNED) AS fee_year
    FROM refs r
    JOIN revenue_entry e ON e.sync_ref_type = r.ref_type
        AND e.sync_ref_no COLLATE utf8mb4_0900_ai_ci = r.ref_no
    WHERE e.active_key = 1
      AND e.recognition IS NOT NULL
      AND e.recognized_amount IS NOT NULL
      AND e.recognized_amount <> 0
      AND e.fee_month_key REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$'
), ordered_years AS (
    SELECT root_id,
           JSON_ARRAYAGG(fee_year) OVER (
               PARTITION BY root_id ORDER BY fee_year
               ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
           ) AS fee_years,
           ROW_NUMBER() OVER (PARTITION BY root_id ORDER BY fee_year) AS rn
    FROM distinct_years
)
UPDATE formal_project p
LEFT JOIN ordered_years y ON y.root_id = p.id AND y.rn = 1
SET p.revenue_years = COALESCE(y.fee_years, JSON_ARRAY())
WHERE (p.active_key = 1 OR p.merged_by_id IS NOT NULL)
  AND NOT (p.revenue_years <=> COALESCE(y.fee_years, JSON_ARRAY()));
