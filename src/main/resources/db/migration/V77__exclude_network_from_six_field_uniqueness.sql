-- 已升级到六字段规则的数据库也须恢复网络化免判重；其他分类保留并发约束。
ALTER TABLE revenue_entry
 DROP INDEX uk_revenue_business,
 ADD UNIQUE KEY uk_revenue_business(fee_month_key,contract_number_key,clause_number_key,
 business_number_hash,natural_customer_name_hash,product_code_hash,business_unique_active_key);
