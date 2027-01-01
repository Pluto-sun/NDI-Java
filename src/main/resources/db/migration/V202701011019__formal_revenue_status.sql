-- DISTINCT forces materialization when reading the target table. ROUND on DECIMAL uses HALF_UP.
UPDATE formal_project AS project
JOIN (
    SELECT DISTINCT id,
        CASE
            WHEN revenue_total < 0 THEN '计收异常'
            WHEN revenue_total = 0 THEN '未计收'
            WHEN contract_amount IS NULL OR net5g IS NULL OR gewu IS NULL OR big_data IS NULL
                OR wangwu IS NULL OR net5g + gewu + big_data + wangwu <= 0 THEN '已计收（无签约额）'
            WHEN ROUND(revenue_total, 2) >= ROUND((net5g + gewu + big_data + wangwu) * 0.94, 2)
                THEN '计收完成'
            ELSE '部分计收'
        END AS new_status
    FROM formal_project
) AS computed ON computed.id = project.id
SET project.revenue_status = computed.new_status
WHERE project.revenue_status <> computed.new_status;
