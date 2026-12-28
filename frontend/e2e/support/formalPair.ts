import { expect, type APIRequestContext } from '@playwright/test';
import { ids } from './projects';
import { importWorkbook } from './importWorkbook';
const root = 'http://127.0.0.1:18080/api/v1/formal-projects';
const admin = { 'X-NDI-Actor-Id': ids.admin };
export async function workbook(
  request: APIRequestContext,
  prefix: string,
  city = '',
  withFallback = false,
  count = withFallback ? 3 : 2,
) {
  const reference = await request.get(root + '/reference', { headers: admin });
  expect(reference.ok()).toBeTruthy();
  const provinces = (await reference.json()).data.provinces as { id: string; name: string }[];
  const province = provinces.find((p) => p.id === ids.province)?.name;
  const source = provinces.find((p) => p.id !== ids.province)?.name;
  if (!province || !source) throw new Error('缺少归属或来源省分');
  return {
    name: '正式项目.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(
      Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)).map((suffix) => ({
        统一项目名称: prefix + suffix,
        合同编号: withFallback && suffix === 'A' ? '' : prefix + suffix,
        业务编号: withFallback && suffix === 'A' ? '　' + prefix + suffix + '　' : '',
        签约项目来源组织: '异省组织',
        签约项目来源省分: source,
        签约计收归属省分: province,
        归属地市: city,
        客户名称: '测试客户',
        客户所属行业: '',
        负责人: '',
        应用场景: '',
        签约主体: '',
        签约日期: '2026-01-01',
        '合同总额（万元）': '80',
        '5G（万元）': '',
        '格物（万元）': '60',
        '工业大数据（万元）': '',
        '万悟（万元）': '',
        合同名称: '',
        '确认修改统一项目名称（是/否）': '否',
      })),
      {},
      undefined,
      false,
    ),
  };
}
export async function createFormalBatch(
  request: APIRequestContext,
  prefix: string,
  withFallback = false,
  count = withFallback ? 3 : 2,
) {
  const response = await request.post(root + '/imports/preview', {
    headers: admin,
    multipart: { file: await workbook(request, prefix, '本地演示市', withFallback, count) },
  });
  const draft = (await response.json()).data;
  const created = await request.post(root + '/imports/' + draft.id + '/confirm', {
    headers: admin,
    data: { version: draft.version, decisions: [] },
  });
  expect((await created.json()).data).toMatchObject({
    status: 'APPLIED',
    affected: count,
  });
  const list = await request.get(root + '?size=100&keyword=' + prefix, { headers: admin });
  const items = (await list.json()).data.items as { id: string; version: number; refNo: string }[];
  expect(items).toHaveLength(count);
  return items;
}
export function createFormalPair(request: APIRequestContext, prefix: string) {
  return createFormalBatch(request, prefix);
}
