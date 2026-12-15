# 本机 Docker MySQL 访问方法

已检查当前运行配置：容器 ndi-java-mysql-1，镜像 mysql:8.4，本机端口 3307 映射到容器 3306，数据库 ndi，账号 ndi。数据保存在容器挂载的数据卷中，镜像本身不保存业务数据。

## 在容器内连接（本机无需安装 MySQL 客户端）

```sh
docker exec -it ndi-java-mysql-1 mysql -u ndi -p ndi
```

在提示符输入数据库密码；本地默认配置见项目 application-local.yml 或 docker/compose.yml。若初始化后修改了配置，已有数据卷中的数据库密码不一定同步改变。

进入后执行：

```sql
SHOW DATABASES;
USE ndi;
SHOW TABLES;
DESCRIBE revenue_entry;
SELECT * FROM revenue_entry LIMIT 10;
```

revenue_entry 是计收明细表；其他表名以 SHOW TABLES 的实际结果为准。退出执行 exit。

## 从本机客户端连接

```sh
mysql --host=127.0.0.1 --port=3307 --user=ndi --password ndi
```

IDEA Database、DataGrip、DBeaver 等工具选择 MySQL：主机 127.0.0.1，端口 3307，用户 ndi，数据库 ndi，密码同上。使用本机映射端口 3307；容器内连接使用内部默认端口 3306。

## Sequel Ace 中 BINARY 字段显示异常

本项目的 id、province_id 等字段使用 BINARY(16) 保存 UUID，读写代码使用 UUID_TO_BIN／BIN_TO_UUID 转换。此类值是原始二进制，不是 UTF-8 文本；按文字显示会出现不可读字符，修改 Encoding 不会将其转换为 UUID。

在 Sequel Ace 查询界面执行：

```sql
SELECT
  BIN_TO_UUID(id) AS id,
  BIN_TO_UUID(province_id) AS province_id,
  account_month,
  contract_no,
  clause_no
FROM revenue_entry
LIMIT 20;
```

项目当前使用未交换字节顺序的 UUID_TO_BIN(value)，查询对应使用 BIN_TO_UUID(value)，不要额外传入 1。二进制哈希等非 UUID 字段应使用 HEX(字段名) 查看十六进制，不应使用 BIN_TO_UUID。若 VARCHAR／TEXT 中的中文也显示异常，再检查连接字符集是否为 utf8mb4。

MySQL 官方函数说明：https://dev.mysql.com/doc/refman/8.4/en/miscellaneous-functions.html#function_bin-to-uuid

## 不写查询，直接在“内容”视图显示 UUID

不需要修改表结构。Sequel Ace 已支持 BINARY(16) 列的 UUID 显示格式覆盖：打开数据表的“内容（Content）”页，在 id 等 UUID 列的列标题处右键，选择 UUID 格式（相关入口可能显示为 Format Override／显示格式）。对其他 UUID 关联列分别配置即可。该功能只改变客户端显示，数据库仍保存原始 BINARY(16)。若安装版本没有这一选项，先更新 Sequel Ace。

此配置仅用于确实保存 UUID 的列；二进制哈希列不能按 UUID 解释。无需将主外键改为 CHAR(36)，也无需增加展示字段。

依据：Sequel Ace 官方实现 https://github.com/Sequel-Ace/Sequel-Ace/pull/2054 ，其说明明确针对 Content 视图；使用入口参见 https://github.com/Sequel-Ace/Sequel-Ace/issues/2148 。

## WHERE 条件与复制值核对

BINARY(16) 主键的查询建议写为 WHERE id = UUID_TO_BIN('固定的UUID字符串')。不要复制按文本显示的原始二进制字符，也不要使用 UUID_TO_BIN(UUID())，因为 UUID() 每次调用都会生成新值。项目未启用字节顺序交换，UUID_TO_BIN 不传第二参数 1。

例如：

```sql
SELECT * FROM revenue_entry
WHERE id = UUID_TO_BIN('11111111-1111-4111-8111-111111111111');
```

上述 UUID 是示例，需要替换为目标记录的实际 UUID。同一记录的已保存 ID 不会因查看或复制而变化。若客户端每次复制所得 UUID 不同，先通过以下只读查询取得文本格式的实际值，排除显示或复制转换的问题：

```sql
SELECT BIN_TO_UUID(id) AS uuid_text, HEX(id) AS id_hex,
       account_month, contract_no, clause_no
FROM revenue_entry
LIMIT 10;
```

复制 uuid_text 列的同一单元格用于 UUID_TO_BIN；或复制 id_hex 中的 32 位十六进制字符串，使用 WHERE id = X'该32位字符串'。两者均对二进制主键作等值比较，无需修改表结构。核对时通过合同编号、条款编号等业务信息确认是同一条记录，不能仅比较未指定排序的结果行位置。

## 查看项目三化类别

项目管理的当前分类在 project_category_amount 表：project_id 关联 project_project.id，category_code 保存类别代码，expected_amount 保存分类预计金额。NETWORK 对应网络化；GEWU（格物）与 BIG_DATA（工业大数据）对应数字化；WANGWU（万悟）对应智能化。同一项目支持多行、多类别，金额为 0 的分类行也表示该类别存在。

```sql
SELECT p.project_code, p.project_name, c.category_code,
       CASE c.category_code
         WHEN 'NETWORK' THEN '网络化'
         WHEN 'GEWU' THEN '数字化（格物）'
         WHEN 'BIG_DATA' THEN '数字化（工业大数据）'
         WHEN 'WANGWU' THEN '智能化（万悟）'
       END AS category_name,
       c.expected_amount
FROM project_project p
JOIN project_category_amount c ON c.project_id = p.id
WHERE p.project_code = '替换为项目编号';
```

在 Sequel Ace 内容视图直接查看时，先在 project_project 查到项目 id，再到 project_category_amount 按 project_id 对应；两列均配置为 UUID 显示后便于核对。
