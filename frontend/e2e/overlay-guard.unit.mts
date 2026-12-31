import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formSnapshot, shouldBlockHistory } from '../src/shared/ui/overlayGuard.ts';

test('恢复草稿和自定义选项按值比较，清空新增字段后可直接退出', () => {
  const original = formSnapshot({ fields: { name: '项目' }, province: 'GD', amount: 0 });
  assert.notEqual(original, formSnapshot({ province: 'BJ', fields: { name: '项目' }, amount: 0 }));
  assert.equal(
    original,
    formSnapshot({ province: 'GD', fields: { remark: '', name: '项目' }, amount: 0 }),
  );
  assert.notEqual(original, formSnapshot({ province: 'GD', fields: { name: '草稿' }, amount: 0 }));
  assert.notEqual(original, formSnapshot({ province: 'GD', fields: { name: '项目' }, amount: '' }));
});
test('后退防止丢失任意层输入或中断提交，成功跳转和干净历史放行', () => {
  const clean = () => false,
    dirty = () => true;
  assert.equal(shouldBlockHistory('POP', [clean, dirty]), true);
  assert.equal(shouldBlockHistory('POP', [dirty, clean]), true);
  assert.equal(shouldBlockHistory('POP', [clean]), false);
  assert.equal(shouldBlockHistory('POP', []), false);
  assert.equal(shouldBlockHistory('REPLACE', [dirty]), false);
});

test('遮罩只在无修改且空闲时允许退出', async () => {
  const { canCloseMask } = await import('../src/shared/ui/overlayGuard.ts');
  assert.equal(canCloseMask(false, false), true);
  for (const [dirty, busy] of [
    [true, false],
    [false, true],
    [true, true],
  ])
    assert.equal(canCloseMask(dirty, busy), false);
});
