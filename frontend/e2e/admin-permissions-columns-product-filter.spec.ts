import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { selectAntdMultiOptions, selectAntdOption } from './antd-helpers';
import { chooseActor, ids } from './support/projects';

const api = 'http://127.0.0.1:18080/api/v1';
const adminHeaders = { 'X-NDI-Actor-Id': ids.admin };

test('权限矩阵新增两行与十三项锁定页、列配置默认折叠/不可排序提示、正式项目表头排序与所属产品多选筛选', async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 850 });

  // 1. /admin/permissions：新两行（合并记录、异常计收治理）与 13 锁定系统页清单
  await page.goto('/admin/permissions');
  await chooseActor(page, ids.admin);
  await expect(
    page.getByRole('checkbox', { name: '合并记录 - 页面访问', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('checkbox', { name: '合并记录 - 编辑/维护', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('checkbox', { name: '异常计收治理 - 页面访问', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('checkbox', { name: '异常计收治理 - 编辑/维护', exact: true }),
  ).toBeVisible();

  const lockedCard = page.getByTestId('permission-matrix-locked-admin-pages');
  await expect(lockedCard).toBeVisible();
  await expect(lockedCard).toContainText('共 13 项');
  await expect(lockedCard).toContainText('操作日志（/admin/operation-logs）');
  await expect(lockedCard).toContainText('意见收集（/admin/feedback）');
  await expect(lockedCard).toContainText('账号导入（/admin/accounts/import）');
  await expect(lockedCard).toContainText('审批规则配置（/admin/approval-policies）');
  await expect(lockedCard).toContainText('列表列配置（/admin/list-columns）');

  // 2. /admin/list-columns：「默认折叠」Tag 说明与不可排序开关 Tooltip
  await page.goto('/admin/list-columns');
  await selectAntdOption(page, page.getByTestId('list-columns-select'), '正式项目');

  const defaultHiddenTag = page.getByTestId('list-column-default-hidden-bizNoFallback');
  await expect(defaultHiddenTag).toBeVisible();
  await expect(defaultHiddenTag).toHaveText('默认折叠');
  await defaultHiddenTag.hover();
  await expect(page.getByRole('tooltip').last()).toContainText('默认折叠：首屏不默认展示');

  const unsortableWrap = page.getByTestId('list-column-unsortable-fourProducts');
  await expect(unsortableWrap).toBeVisible();
  await expect(page.getByTestId('list-column-sortable-fourProducts')).toBeDisabled();
  await unsortableWrap.hover();
  await expect(page.getByRole('tooltip').last()).toContainText('复合聚合列不支持排序');

  // 为正式项目启用合同总额排序（结束后恢复默认）
  const catalogRes = await request.get(api + '/admin/list-columns', { headers: adminHeaders });
  expect(catalogRes.ok(), await catalogRes.text()).toBe(true);
  const formalList = (await catalogRes.json()).data.lists.find(
    (item: { id: string }) => item.id === 'FORMAL_PROJECTS',
  );
  const sortableRes = await request.put(api + '/admin/list-columns/FORMAL_PROJECTS', {
    headers: adminHeaders,
    data: {
      fixedFields: formalList.fixedFields,
      hiddenFields: formalList.hiddenFields,
      defaultOrder: formalList.defaultOrder,
      sortableFields: Array.from(new Set([...formalList.sortableFields, 'contractAmount'])),
      version: formalList.version,
    },
  });
  expect(sortableRes.ok(), await sortableRes.text()).toBe(true);

  try {
    // 3. /projects：隔离造数、表头点击排序（URL 同步）与「所属产品」多选筛选
    const prefix = 'GOLD-' + randomUUID().slice(0, 8);
    const refRes = await request.get(api + '/formal-projects/reference', { headers: adminHeaders });
    expect(refRes.ok(), await refRes.text()).toBe(true);
    const provinces = (await refRes.json()).data.provinces as { id: string; name: string }[];
    const sourceProvince = provinces.find((p) => p.id === ids.province)?.name ?? provinces[0]?.name;
    if (!sourceProvince) throw new Error('缺少可用来源省分');

    for (const item of [
      { suffix: '5G', amount: 120, products: { net5g: 120 } },
      { suffix: 'GW', amount: 350, products: { gewu: 350 } },
    ]) {
      const refNo = `${prefix}-${item.suffix}`;
      const res = await request.post(api + '/formal-projects', {
        headers: adminHeaders,
        data: {
          action: 'CREATE',
          refType: 'CONTRACT',
          refNo,
          sourceOrg: '黄金预检来源组织',
          sourceProvince,
          provinceId: ids.province,
          cityId: ids.city,
          unifiedName: refNo,
          contractAmount: item.amount,
          products: item.products,
        },
      });
      expect(res.ok(), await res.text()).toBe(true);
    }

    await page.goto('/projects?keyword=' + encodeURIComponent(prefix));
    const table = page.getByTestId('formal-project-table');
    const dataRows = table.locator('tbody tr.ant-table-row');
    await expect(dataRows).toHaveCount(2);

    // 点击表头排序（升序 -> 降序）并校验 URL 同步
    const contractHeader = table.locator('thead th[data-column-id="contractAmount"]');
    await expect(contractHeader).toBeVisible();
    await contractHeader.click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get('sortField'))
      .toBe('contractAmount');
    await expect.poll(() => new URL(page.url()).searchParams.get('sortDirection')).toBe('ASC');
    await expect(dataRows.nth(0)).toContainText(`${prefix}-5G`);
    await expect(dataRows.nth(1)).toContainText(`${prefix}-GW`);

    await contractHeader.click();
    await expect.poll(() => new URL(page.url()).searchParams.get('sortDirection')).toBe('DESC');
    await expect(dataRows.nth(0)).toContainText(`${prefix}-GW`);
    await expect(dataRows.nth(1)).toContainText(`${prefix}-5G`);

    // 所属产品多选筛选：单选专网 -> 命中 1 条；多选专网+格物 -> OR 语义命中 2 条
    const productsFilter = page.getByTestId('formal-project-products-filter');
    await selectAntdMultiOptions(page, productsFilter, ['专网']);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.getAll('products')).toEqual(['NET5G']);
    await expect(dataRows).toHaveCount(1);
    await expect(dataRows.nth(0)).toContainText(`${prefix}-5G`);

    await selectAntdMultiOptions(page, productsFilter, ['格物']);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.getAll('products').sort())
      .toEqual(['GEWU', 'NET5G']);
    await expect(dataRows).toHaveCount(2);
  } finally {
    await request.post(api + '/admin/list-columns/FORMAL_PROJECTS/reset-default', {
      headers: adminHeaders,
      data: {},
    });
  }
});
