import { expect, type APIRequestContext } from '@playwright/test';
export const requiredRevenueFields = {
  费用账期: '202609',
  省份名称: '本地演示省',
  '地市/组织名称': '本地演示市',
  '业务号码/项目编号': '000042',
  产品名称: '验收产品',
};

const root = 'http://127.0.0.1:18080/api/v1/revenue/entries';
export async function clearRevenueImportTask(request: APIRequestContext, actor: string) {
  const response = await request.get(root + '/imports/task', {
    headers: { 'X-NDI-Actor-Id': actor },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const task = ((await response.json()) as { data?: { id: string; version: number } | null }).data;
  if (!task) return;
  const deleted = await request.delete(
    `${root}/imports/task?expectedTaskId=${task.id}&expectedVersion=${task.version}`,
    { headers: { 'X-NDI-Actor-Id': actor } },
  );
  expect(deleted.ok(), await deleted.text()).toBeTruthy();
}
