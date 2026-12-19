import { type Locator, type Page } from '@playwright/test';
import { selectAntdMultiOptions } from '../antd-helpers';

export async function chooseListOptions(
  page: Page,
  label: string,
  values: string[],
  clear = false,
) {
  await selectAntdMultiOptions(page, label, values, { clear });
}

export async function submitRecognition(dialog: Locator) {
  await dialog.getByRole('button', { name: '提交认定申请', exact: true }).click();
  await dialog.getByRole('button', { name: '确认提交', exact: true }).click();
}
