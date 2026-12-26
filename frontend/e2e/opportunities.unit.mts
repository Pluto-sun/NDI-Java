import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveIndustryLabel } from '../src/features/projects/projectIndustryOptions.ts';
import { query } from '../src/features/workbench/dashboardQuery.ts';

test('商机列表与详情优先使用有效行业字典，兼容导入的名称与缺失编码', () => {
  const industries = [{ code: 'P01', label: '新能源' }];
  for (const value of ['P01', '新能源'])
    assert.equal(resolveIndustryLabel(value, industries), '新能源');
  for (const value of ['P02', '', undefined, null])
    assert.equal(resolveIndustryLabel(value, industries), '其他');
});

test('历史趋势跨年查询保留终止项目，清空阶段和产品后不再传递旧筛选', () => {
  const filters = {
    from: '2025-12',
    to: '2026-01',
    includeTerminated: true,
    part: 'TREND',
  } as const;
  const previous = query({ ...filters, stage: 'CONVERTED', product: 'GEWU' });
  const cleared = query({ ...filters, stage: '', product: undefined });
  assert.deepEqual(Object.fromEntries(cleared), { ...filters, includeTerminated: 'true' });
  assert.equal(previous.get('stage'), 'CONVERTED');
  assert.equal(previous.get('product'), 'GEWU');
});
