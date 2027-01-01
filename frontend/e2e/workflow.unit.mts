import assert from 'node:assert/strict';
import test from 'node:test';
import { statusLabels, title } from '../src/features/approvals/approvalLabels.ts';
import type { ApprovalSummary, ReferenceData } from '../src/shared/types';
import { mayWithdraw } from '../src/features/approvals/approvalLabels.ts';
import { build } from './support/unitBuild.mts';

const reference = { stages: [{ code: 'CONVERTED', label: '已转签' }] } as ReferenceData;

test('重大变更标题区分单项与合并申请，缺失类型时仍展示重大变更', () => {
  for (const [changeType, label] of [
    ['PROJECT_NAME', '名称变更'],
    ['TOTAL_AMOUNT', '金额变更'],
    ['STAGE_ROLLBACK', '阶段回退'],
    ['TERMINATE', '项目终止'],
    ['FIELD_CHANGES', '重大变更'],
    [null, '重大变更'],
  ] as const) {
    assert.equal(
      title({ requestType: 'MAJOR_CHANGE', changeType } as ApprovalSummary, reference),
      label,
    );
  }
});

test('推进审批标题逐端解析阶段，历史字典缺项保留原编码', () => {
  const request = {
    requestType: 'STAGE_ADVANCEMENT',
    fromStageCode: 'OLD',
    targetStageCode: 'CONVERTED',
  } as ApprovalSummary;
  assert.equal(title(request, reference), 'OLD → 已转签');
});

test('审批记录分别展示撤销、驳回与数据冲突', () => {
  assert.deepEqual(statusLabels, {
    PENDING: '待审批',
    APPROVED: '已通过',
    REJECTED: '已驳回',
    WITHDRAWN: '已撤销',
    CONFLICT: '数据冲突',
  });
});

test('仅我发起的待审且服务端明确允许的单据可撤回', () => {
  const item = { status: 'PENDING', viewBucket: 'submitted', canWithdraw: true } as const;
  assert.equal(mayWithdraw('submitted', item), true);
  for (const view of ['processed', 'inbox'] as const) {
    assert.equal(mayWithdraw(view, item), false);
    assert.equal(mayWithdraw('submitted', { ...item, viewBucket: view }), false);
  }
  for (const status of ['WITHDRAWN', 'CONFLICT', 'APPROVED', 'REJECTED'] as const)
    assert.equal(mayWithdraw('submitted', { ...item, status }), false);
  assert.equal(mayWithdraw('submitted', { ...item, canWithdraw: false }), false);
});

test('统一撤回六来源仅提交来源标识，成功才触发计数刷新', async (t) => {
  const { outputFiles } = await build({
    entryPoints: ['src/features/approvals/unifiedApprovalsApi.ts'],
    bundle: true,
    format: 'esm',
    write: false,
  });
  const { withdrawUnifiedApproval } = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );
  const events = new EventTarget();
  let count = 0;
  events.addEventListener('ndi:notification-counts-changed', () => count++);
  for (const [key, value] of Object.entries({
    window: events,
    sessionStorage: { getItem: () => null },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  let status = 200;
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: status === 200 ? 'OK' : 'ERROR', data: null }, { status }),
  );
  for (const sourceType of [
    'PROJECT_STAGE',
    'PROJECT_CITY_CHANGE',
    'PROJECT_PROVINCE_CHANGE',
    'REVENUE_RECOGNITION',
    'FORMAL_PROJECT',
    'AGENT_REVIEW',
  ]) {
    await withdrawUnifiedApproval({ id: 'abc', sourceType, title: '不应提交', canWithdraw: true });
    const [url, init] = fetch.mock.calls.at(-1).arguments;
    assert.equal(url, '/api/v1/approvals/unified/abc/withdraw');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { sourceType });
  }
  assert.equal(count, 6);
  for (status of [403, 409])
    await assert.rejects(withdrawUnifiedApproval({ id: 'abc', sourceType: 'AGENT_REVIEW' }), {
      status,
    });
  assert.equal(count, 6);
});
