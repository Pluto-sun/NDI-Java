import test from 'node:test';
import assert from 'node:assert/strict';
import { historyText } from '../src/features/admin/operationLogs/history.ts';
import { readQuery, filterParams } from '../src/features/admin/operationLogs/query.ts';

test('北京时间跨年零点默认近30个自然日，重置不继承全量标记', () => {
  const query = readQuery(new URLSearchParams(), new Date('2026-12-31T16:00:00Z'));
  assert.deepEqual(query, { from: '2026-12-03', to: '2027-01-01', page: 0, size: 20 });
});

test('清空日期显式查全量，已应用筛选经 URL 往返，导出排除分页', () => {
  const filters = {
    actor: ' 李 ',
    module: 'ADMIN',
    actionType: 'EXPORT',
    result: 'SUCCESS',
    keyword: 'A+B & C',
  };
  const params = filterParams(filters);
  assert.deepEqual(Object.fromEntries(params), { ...filters, actor: '李', allTime: 'true' });
  params.set('page', '2');
  params.set('size', '50');
  const applied = readQuery(new URLSearchParams(params.toString()));
  assert.equal(applied.page, 2);
  assert.equal(applied.size, 50);
  assert.deepEqual(Object.fromEntries(filterParams(applied)), {
    ...filters,
    actor: '李',
    allTime: 'true',
  });
});
test('单边日期不补另一端', () => {
  const query = readQuery(new URLSearchParams('to=2026-01-02'));
  assert.equal(filterParams(query).toString(), 'to=2026-01-02');
});

test('历史只展示脱敏载荷，空值标未记录，保留零、布尔值和批次数量', () => {
  assert.equal(historyText({}), '未记录');
  assert.equal(historyText(null), '未记录');
  assert.deepEqual(
    JSON.parse(historyText({ count: 0, changed: false, before: null, records: [{ value: '' }] })),
    {
      count: 0,
      changed: false,
      before: '未记录',
      records: [{ value: '未记录' }],
    },
  );
});
