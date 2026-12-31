import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawerSearch, listSearch } from '../src/shared/ui/ledgerDrawer.ts';

test('排产编辑双向保留多月、分页、排序和搜索原文', () => {
  const query = '?month=2026-01&month=2026-02&page=2&size=50&sortField=date&search=a%20b';
  assert.equal(drawerSearch(query, 'mode=edit'), query + '&mode=edit');
  assert.equal(listSearch('/scheduling', drawerSearch(query, 'mode=edit')), query);
  assert.equal(listSearch('/scheduling', '?mode=edit'), '');
});

test('格物明细返回列表保留起始月和分页', () => {
  assert.equal(
    listSearch('/capability/gewu-devices', '?from=2026-02&page=1'),
    '?from=2026-02&page=1',
  );
});
