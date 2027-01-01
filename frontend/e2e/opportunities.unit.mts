import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveIndustryLabel } from '../src/features/projects/projectIndustryOptions.ts';
import { query } from '../src/features/workbench/dashboardQuery.ts';
import {
  currentIndustryProduct,
  industryProducts,
  industryProductOptions,
} from '../src/shared/projects/industryProduct.ts';
import { PROJECT_STANDARD_INDUSTRIES } from '../src/features/projects/projectIndustryOptions.ts';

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

test('行业版产品仅八项，所属行业仍有 P08 钢铁', () => {
  const expected = ['能源版', '化工版', '电子版', '轻工版', '矿山版', '汽车版', '装备版', '其他'];
  assert.deepEqual(industryProducts, expected);
  assert.equal(currentIndustryProduct('钢铁版'), '');
  assert.equal(currentIndustryProduct(null), '');
  assert.equal(currentIndustryProduct('汽车版'), '汽车版');
  assert.deepEqual(
    industryProductOptions,
    expected.map((value) => ({ value, label: value })),
  );
  assert.equal(resolveIndustryLabel('P08', PROJECT_STANDARD_INDUSTRIES), '钢铁');
});

import { leaderDefault, leaderNeedsReview } from '../src/features/projects/leaderDefault.ts';
test('新增省分负责人按有序账号 ID 排除占用，保护存量、手选和手清', () => {
  const candidates = [
    { id: 'me', displayName: '同名' },
    { id: 'other', displayName: '同名' },
  ];
  assert.equal(leaderDefault('new', candidates, []).candidate?.id, 'me');
  assert.equal(leaderDefault('new', candidates, ['me']).candidate?.id, 'other');
  assert.equal(leaderDefault('new', [], []).empty, true);
  for (const source of ['existing', 'manual', 'cleared'] as const)
    assert.deepEqual(leaderDefault(source, candidates, []), { empty: false });
  assert.equal(leaderNeedsReview('b', 'a', 'outside', candidates), true);
  assert.equal(leaderNeedsReview('b', 'a', 'outside', Array(100).fill(candidates[0])), false);
  assert.equal(leaderNeedsReview('a', 'a', 'outside', candidates), false);
});
