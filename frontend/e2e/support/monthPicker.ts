import { expect, type Locator } from '@playwright/test';
import { fillAntdDatePicker } from '../antd-helpers';

export async function pickMonth(control: Locator, value: string) {
  await fillAntdDatePicker(control.page(), control, value);
  if (value !== '') {
    await expect(control).toHaveValue(value);
  }
}
