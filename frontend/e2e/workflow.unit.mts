import assert from 'node:assert/strict';
import test from 'node:test';
import { statusLabels, title } from '../src/features/approvals/approvalLabels.ts';
import type { ApprovalSummary, ReferenceData } from '../src/shared/types';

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
