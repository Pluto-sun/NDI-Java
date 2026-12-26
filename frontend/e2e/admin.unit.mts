import assert from 'node:assert/strict';
import test from 'node:test';
import {
  firstAccessibleRoute,
  PERMISSION_MODULE_GROUPS,
  togglePagePermission,
} from '../src/shared/auth/permissions.ts';
import { createHash } from 'node:crypto';
import { sha256Hex, requestUuid } from '../src/shared/util/crypto.ts';

test('HTTP 兼容摘要覆盖空文件、文本及 20 MB 二进制数据', () => {
  for (const bytes of [
    new Uint8Array(),
    new TextEncoder().encode('中文 abc'),
    new Uint8Array(20 * 1024 * 1024).fill(139),
  ]) {
    assert.equal(sha256Hex(bytes.buffer), createHash('sha256').update(bytes).digest('hex'));
  }
});

test('没有 SubtleCrypto 或 randomUUID 时仍使用安全随机数生成 UUID', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues } });
  try {
    const ids = Array.from({ length: 1000 }, () => requestUuid());
    assert.equal(new Set(ids).size, 1000);
    for (const id of ids)
      assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    assert.equal(
      sha256Hex(new TextEncoder().encode('abc').buffer),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  } finally {
    if (previous) Object.defineProperty(globalThis, 'crypto', previous);
    else Reflect.deleteProperty(globalThis, 'crypto');
  }
});

test('仅有排产访问权落在排产页，空权限或仅有操作权回个人设置', () => {
  assert.equal(firstAccessibleRoute(new Set(['production:view'])), '/scheduling');
  assert.equal(firstAccessibleRoute(new Set()), '/account');
  assert.equal(firstAccessibleRoute(new Set(['production:create'])), '/account');
});

test('排产访问权控制下属操作，撤销时保留其他页面权限和原始快照', () => {
  const ledger = PERMISSION_MODULE_GROUPS.flatMap((group) => group.items).find(
    (item) => item.route === '/scheduling',
  );
  assert.ok(ledger);
  const unrelated = new Set(['projects:view']);
  assert.deepEqual(togglePagePermission(unrelated, ledger, 'create', true), unrelated);
  const granted = togglePagePermission(unrelated, ledger, 'view', true);
  assert.deepEqual(granted, new Set(['projects:view', 'production:view']));
  let draft = granted;
  for (const action of ['create', 'edit', 'delete', 'import', 'export'] as const)
    draft = togglePagePermission(draft, ledger, action, true);
  assert.deepEqual(
    draft,
    new Set([
      'projects:view',
      'production:view',
      'production:create',
      'production:edit',
      'production:delete',
      'production:import',
      'production:export',
    ]),
  );
  assert.deepEqual(togglePagePermission(draft, ledger, 'view', false), new Set(['projects:view']));
  assert.deepEqual(unrelated, new Set(['projects:view']));
  assert.deepEqual(granted, new Set(['projects:view', 'production:view']));
});
