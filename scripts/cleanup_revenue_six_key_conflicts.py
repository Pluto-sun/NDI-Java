#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""只处理数字化、智能化冲突；默认演练，执行前备份，歧义或待审记录阻断整次处理。"""
import argparse
import getpass
import hashlib
import json
import subprocess
import uuid
from collections import defaultdict
from datetime import datetime
from pathlib import Path

KEYS = ('fee', 'contract', 'clause', 'business', 'customer', 'product')
STATE = "SHA2(CONCAT_WS('|',HEX(e.id),e.version_no,CAST(e.source_fields AS CHAR),COALESCE(CAST(e.recognition AS CHAR),''),COALESCE(CAST(e.recognized_amount AS CHAR),''),CAST(e.updated_at AS CHAR)),256)"
GROUP = 'fee_month_key,contract_number_key,clause_number_key,business_number_hash,natural_customer_name_hash,product_code_hash'
REVIEWED = "JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$.\"三化分类\"')) IN ('数字化','智能化')"


def plan(records):
    groups = defaultdict(list)
    for row in records:
        if row['category'] in ('数字化', '智能化'):
            groups[tuple(row[k] for k in KEYS)].append(row)
    result = []
    for rows in groups.values():
        if len(rows) < 2:
            continue
        claimed = [r for r in rows if r['recognized'] is not None]
        if len(claimed) > 1:
            raise ValueError('同组多条已认领，须人工处理：' + ','.join(r['id'] for r in rows))
        if any(r['pending'] for r in rows):
            raise ValueError('冲突组存在待审申请，须人工处理：' + ','.join(r['id'] for r in rows))
        ordered = sorted(rows, key=lambda r: (r['recognized'] is None, r['created'], r['id']))
        keeper = ordered[0]['id']
        for row in ordered:
            result.append(dict(row, keep=keeper, remove=row['id'] != keeper))
    return result


def run(container, database, sql):
    # 凭据只在容器内传给进程，不写文件、不进入日志及命令参数。
    command = 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot "$1" --batch --raw --skip-column-names --default-character-set=utf8mb4'
    proc = subprocess.run(['docker', 'exec', '-i', container, 'sh', '-c', command, 'mysql', database], input=sql, text=True, capture_output=True)
    if proc.returncode:
        raise RuntimeError(proc.stderr.strip())
    return proc.stdout


def literal(value):
    return "CONVERT(UNHEX('%s') USING utf8mb4)" % str(value).encode('utf-8').hex()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--container', default='ndi-java-mysql-1')
    parser.add_argument('--database', default='ndi')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--apply', action='store_true', help='执行软删除；不指定时仅输出处理计划')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    sql = f'''SET time_zone='+08:00'; START TRANSACTION READ ONLY;
SELECT JSON_OBJECT('id',BIN_TO_UUID(e.id),'version',e.version_no,'state',{STATE},'created',CAST(e.created_at AS CHAR),'recognized',CAST(e.recognized_amount AS CHAR),'category',JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$."三化分类"')),
'fee',e.fee_month_key,'contract',e.contract_number_key,'clause',e.clause_number_key,'business',HEX(e.business_number_hash),'customer',HEX(e.natural_customer_name_hash),'product',HEX(e.product_code_hash),
'pending',EXISTS(SELECT 1 FROM revenue_recognition_request r WHERE r.entry_id=e.id AND r.status='PENDING'))
FROM revenue_entry e WHERE e.active_key=1 AND {REVIEWED}; COMMIT;'''
    records = [json.loads(line) for line in run(args.container, args.database, sql).splitlines() if line.startswith('{')]
    decisions = plan(records)
    run_id = str(uuid.uuid4())
    manifest = {'runId': run_id, 'operator': getpass.getuser(), 'container': args.container, 'database': args.database, 'decisions': decisions}
    target = args.output / ('cleanup-plan-' + run_id + '.json')
    target.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    removed = [r for r in decisions if r['remove']]
    summary = {'groups': len({r['keep'] for r in decisions}), 'keep': len(decisions) - len(removed), 'remove': len(removed), 'plan': str(target), 'applied': False}
    if not args.apply or not removed:
        print(json.dumps(summary, ensure_ascii=False)); return
    backup = args.output / ('database-before-' + run_id + '.sql')
    backup.touch(mode=0o600, exist_ok=False)
    with backup.open('wb') as stream:
        subprocess.run(['docker', 'exec', args.container, 'sh', '-c', 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --skip-lock-tables --set-gtid-purged=OFF --hex-blob --default-character-set=utf8mb4 "$1"', 'backup', args.database], stdout=stream, stderr=subprocess.PIPE, check=True)
    if backup.stat().st_size < 1024:
        raise RuntimeError('数据库备份异常，停止执行')
    sha = hashlib.sha256(backup.read_bytes()).hexdigest()
    values = ','.join("(UUID_TO_BIN(%s),UUID_TO_BIN(%s),%d,%s,%d)" % (literal(r['id']), literal(r['keep']), r['version'], literal(r['state']), int(r['remove'])) for r in decisions)
    # 锁定后核对版本、完整业务状态及待审申请，任何变化都回滚。
    apply_sql = f'''SET time_zone='+08:00';
CREATE TEMPORARY TABLE cleanup_plan(id BINARY(16) PRIMARY KEY,keep_id BINARY(16),ver BIGINT,state_hash VARCHAR(64),remove_row BOOLEAN);
CREATE TEMPORARY TABLE cleanup_guard(ok INT NOT NULL CHECK(ok=1));
INSERT INTO cleanup_plan VALUES {values};
START TRANSACTION;
SELECT BIN_TO_UUID(e.id) FROM revenue_entry e WHERE e.active_key=1 AND {REVIEWED} FOR UPDATE;
INSERT INTO cleanup_guard SELECT COUNT(*)={len(decisions)} FROM cleanup_plan p JOIN revenue_entry e ON e.id=p.id AND e.active_key=1 AND e.version_no=p.ver AND {STATE}=p.state_hash;
INSERT INTO cleanup_guard SELECT COUNT(*)=0 FROM cleanup_plan p JOIN revenue_recognition_request r ON r.entry_id=p.id WHERE r.status='PENDING';
INSERT INTO cleanup_guard SELECT COUNT(*)=0 FROM cleanup_plan p JOIN revenue_entry e ON e.id=p.id WHERE p.remove_row=1 AND e.recognized_amount IS NOT NULL;
INSERT INTO cleanup_guard SELECT COALESCE(SUM(n-1),0)={len(removed)} FROM (SELECT COUNT(*) n FROM revenue_entry e WHERE e.active_key=1 AND {REVIEWED} GROUP BY {GROUP} HAVING COUNT(*)>1) x;
SET @cleanup_at=CURRENT_TIMESTAMP(6);
INSERT INTO system_audit_event(id,actor_id,event_type,resource_type,resource_id,detail,occurred_at)
SELECT UUID_TO_BIN(UUID()),NULL,'REVENUE_DUPLICATE_CLEANUP','REVENUE_ENTRY',e.id,
JSON_OBJECT('runId',{literal(run_id)},'operator',{literal(getpass.getuser())},'keptEntryId',BIN_TO_UUID(p.keep_id),'beforeVersion',e.version_no,'reason','用户确认清理未认领重复记录，优先保留已认领；网络化不处理','backupSha256',{literal(sha)}),@cleanup_at
FROM cleanup_plan p JOIN revenue_entry e ON e.id=p.id WHERE p.remove_row=1;
UPDATE revenue_entry e JOIN cleanup_plan p ON p.id=e.id SET e.deleted_at=@cleanup_at,e.updated_at=@cleanup_at,e.version_no=e.version_no+1 WHERE p.remove_row=1;
INSERT INTO cleanup_guard VALUES (ROW_COUNT()={len(removed)});
COMMIT;
SELECT 'CLEANUP_COMMITTED';'''
    output = run(args.container, args.database, apply_sql)
    if 'CLEANUP_COMMITTED' not in output:
        raise RuntimeError('缺少事务提交结果，请核对审计后再处理')
    summary.update(applied=True, runId=run_id, backup=str(backup), backupSha256=sha)
    (args.output / ('cleanup-result-' + run_id + '.json')).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == '__main__':
    main()
