-- 升级前只读核对；有结果时须人工审阅，不自动删除、合并或修改业务记录。
-- 六字段：费用账期、合同编号、条款编号、业务号码/项目编号、自然客户名称、产品编码。
-- 网络化不参与判重；归一规则与新索引一致，已软删除的记录不参与。
SELECT fee_month_key AS fee_month,
       JSON_ARRAYAGG(BIN_TO_UUID(id)) AS record_ids,
       COUNT(*) AS row_count
FROM revenue_entry
WHERE business_unique_active_key = 1
GROUP BY fee_month_key, contract_number_key, clause_number_key,
         business_number_hash, natural_customer_name_hash, product_code_hash
HAVING COUNT(*) > 1;
