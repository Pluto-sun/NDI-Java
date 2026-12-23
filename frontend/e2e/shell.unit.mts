import test from 'node:test';
import assert from 'node:assert/strict';
import { readCollapsed, writeCollapsed } from '../src/app/sidebarState.ts';
import {
  projectStageLabel,
  PROJECT_STAGE_TAG_COLORS,
  PROJECT_STAGE_TABS,
} from '../src/shared/projects/stageMeta.ts';

test('阶段元数据保留服务端标签优先、旧代码兼容及未知代码回退', () => {
  assert.equal(projectStageLabel('SIGNED', [{ code: 'SIGNED', label: '合同签约' }]), '合同签约');
  assert.equal(projectStageLabel('SOLUTION'), '方案交流');
  assert.equal(projectStageLabel('TERMINATED'), '已终止');
  assert.equal(projectStageLabel('FUTURE'), 'FUTURE');
  assert.equal(projectStageLabel(null), '-');
  assert.equal(PROJECT_STAGE_TAG_COLORS.SIGNED, 'purple');
  assert.deepEqual(
    PROJECT_STAGE_TABS.map((item) => item.label),
    ['全部', '方案交流', '招投标', '已转签约', '已签约（旧）'],
  );
});

test('侧栏折叠跨挂载恢复，非法值与不可用存储回退展开', () => {
  let value: string | null = null;
  const storage = {
    getItem: () => value,
    setItem: (_: string, next: string) => {
      value = next;
    },
  };
  assert.equal(readCollapsed(storage), false);
  writeCollapsed(storage, true);
  assert.equal(readCollapsed(storage), true);
  writeCollapsed(storage, false);
  assert.equal(readCollapsed(storage), false);
  value = 'invalid';
  assert.equal(readCollapsed(storage), false);
  const blocked = {
    getItem: () => {
      throw Error('blocked');
    },
    setItem: () => {
      throw Error('blocked');
    },
  };
  assert.equal(readCollapsed(blocked), false);
  assert.doesNotThrow(() => writeCollapsed(blocked, true));
});
