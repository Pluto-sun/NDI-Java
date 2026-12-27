import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from './support/unitBuild.mts';
test('导入表头别名与一对一匹配', async () => {
  const { outputFiles } = await build({
    entryPoints: ['src/shared/imports/importWizard.ts'],
    bundle: true,
    format: 'esm',
    write: false,
  });
  const { suggestMapping, allowedMappingSource } = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );

  for (const field of [
    '项目总金额（万）',
    '快照月份',
    '工业专网排产（万元）',
    '审签日期',
    '设备接入日期',
    '统计月份',
    '版本更新日期',
    '上线月份',
    '计收月份',
    '智能体开发开始时间',
    '认定金额（万元）',
    '5月Token量（万）',
    '收入（集成）',
  ]) {
    for (const header of [
      field,
      '*' + field,
      field + '（必填，例：广东省）',
      field + '（条件必填，待计收阶段必填，例：HT-001）（AA列）',
      field + '（选填，例：说明（补充））',
    ]) {
      assert.equal(suggestMapping([field], [header])[field], header);
    }
  }
  const owner = '*项目负责人（必填，例：省分负责人）';
  assert.ok(allowedMappingSource('项目负责人', owner));
  assert.ok(!allowedMappingSource('项目负责人', '地市客户经理（必填，例：张三）'));
  assert.equal(
    suggestMapping(['客户需求'], ['项目建设内容', '*客户需求（必填，例：内容）']).客户需求,
    '*客户需求（必填，例：内容）',
  );
  assert.equal(
    suggestMapping(['客户需求'], ['*项目建设内容（选填，例：说明）']).客户需求,
    '*项目建设内容（选填，例：说明）',
  );
  assert.equal(suggestMapping(['备注'], ['备注（选填）']).备注, '');
  assert.equal(
    suggestMapping(['金额（万）'], ['金额（万元）', '金额（万）'])['金额（万）'],
    '金额（万）',
  );
  assert.deepEqual(suggestMapping(['省分', '省份'], ['省份（必填，例：广东）']), {
    省分: '',
    省份: '省份（必填，例：广东）',
  });
});
