-- 仅由隔离浏览器验收脚本调用，禁止用于业务数据库。
-- 固定测试口令只覆盖固定验收账号；本地演示和正式初始化均不设置默认密码。
UPDATE identity_user_account
SET password_hash = '{pbkdf2}34b9b012f04b97dd81d855f581dced016b042f01b3fdd22b03d4db038a3e39322b8453e8056ade651059ee731e0f1cf7'
WHERE login_name IN ('local_province', 'local_city', 'local_reviewer', 'e2e_admin', 'e2e_group');

-- 个人设置用例会修改登录名并撤销全部会话，为各浏览器单独准备同范围账号。
INSERT INTO identity_user_account (id, login_name, display_name, province_id, city_id, enabled, password_hash)
SELECT UUID_TO_BIN(UUID()), CONCAT('e2e_account_', b.browser_name), CONCAT('设置验收', b.browser_name),
       u.province_id, u.city_id, TRUE, u.password_hash
FROM identity_user_account u
JOIN (SELECT 'desktop' AS browser_name UNION ALL SELECT 'chrome'
      UNION ALL SELECT 'firefox' UNION ALL SELECT 'edge') b
  ON u.login_name = IF(b.browser_name = 'desktop', 'local_city', 'local_province');

INSERT INTO identity_user_role (user_id, role_code)
SELECT id, IF(city_id IS NULL, 'PROVINCE_REPORTER', 'CITY_REPORTER')
FROM identity_user_account
WHERE login_name IN ('e2e_account_desktop', 'e2e_account_chrome', 'e2e_account_firefox', 'e2e_account_edge');
