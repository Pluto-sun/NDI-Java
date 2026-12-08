package db.migration;

import java.sql.*;
import java.util.*;
import org.flywaydb.core.api.migration.*;

/** 建约束前完整检查冲突；不删除、不覆盖历史业务数据。 */
public class V75__revenue_six_field_identity extends BaseJavaMigration {
  public void migrate(Context context) throws Exception {
    var c = context.getConnection();
    var conflicts = new ArrayList<String>();
    try (var s = c.createStatement();
        var rs =
            s.executeQuery(
                """
SELECT JSON_ARRAYAGG(BIN_TO_UUID(id)) ids FROM revenue_entry WHERE business_unique_active_key=1
GROUP BY fee_month_key,contract_number_key,clause_number_key,business_number_hash,natural_customer_name_hash,product_code_hash
HAVING COUNT(*)>1
""")) {
      while (rs.next()) conflicts.add(rs.getString(1));
    }
    if (!conflicts.isEmpty())
      throw new SQLException("计收六字段唯一键存在历史冲突，须人工审阅后迁移，记录ID分组：" + String.join("；", conflicts));
    try (var s = c.createStatement()) {
      s.execute(
          "ALTER TABLE revenue_entry MODIFY account_month DATE NULL, MODIFY clause_amount"
              + " DECIMAL(18,2) NULL, MODIFY source_amount DECIMAL(18,2) NULL, DROP INDEX"
              + " uk_revenue_business, ADD UNIQUE KEY"
              + " uk_revenue_business(fee_month_key,contract_number_key,clause_number_key,business_number_hash,natural_customer_name_hash,product_code_hash,business_unique_active_key)");
      s.execute(
          "ALTER TABLE revenue_recognition_request ADD COLUMN imported_recognition BOOLEAN NOT NULL"
              + " DEFAULT FALSE");
    }
  }
}
