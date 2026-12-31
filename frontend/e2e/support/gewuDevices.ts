import { expect, type APIRequestContext } from '@playwright/test';
import type { ImportTask } from '../../src/shared/imports/types';
import type { Listing } from '../../src/features/capabilities/deviceListModel';
import { importWorkbook } from './importWorkbook';
import { ids } from './projects';

const root = 'http://127.0.0.1:18080/api/v1/capability/gewu-devices';
const headers = { 'X-NDI-Actor-Id': ids.admin };

export function deviceRow(project: string, overrides: Record<string, string> = {}) {
  return {
    统计月份: '2026-10',
    所属省分: '本地演示省',
    所属地市: '本地演示市',
    客户名称: '客户全称',
    项目名称: project,
    接口人: '主档接口人',
    所属行业: '装备制造',
    接入设备名称: '数控设备',
    当月新增接入设备数量: '2',
    设备是否可直接连网: '是',
    设备连网方式: '工业网关',
    '接入协议（平台侧）': 'MQTT',
    '接入协议（设备侧）': 'Modbus',
    '日均数据采集量（条）': '1000',
    使用物模型名称: '标准设备物模型',
    ...overrides,
  };
}

export async function devicesFor(request: APIRequestContext, project: string) {
  const response = await request.get(root, { headers, params: { project } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const data: Listing = (await response.json()).data;
  return data.items.filter((row) => row.projectName === project);
}

// Exercise the real import contract. Never replace another test's unfinished task.
export async function importDevices(
  request: APIRequestContext,
  rows: Record<string, string>[],
  expectedError?: RegExp,
  actor = ids.admin,
) {
  const headers = { 'X-NDI-Actor-Id': actor };
  const url = root + '/imports/task';
  const upload = await request.post(url, {
    headers,
    multipart: {
      file: {
        name: '独立设备.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: importWorkbook(rows, {}, undefined, false),
      },
    },
  });
  expect(upload.ok(), await upload.text()).toBeTruthy();
  let task: ImportTask = (await upload.json()).data;
  let confirmed = false;
  try {
    const configuration = {
      sheetName: '验收工作表',
      headerRowNo: 1,
      fieldMapping: Object.fromEntries(Object.keys(rows[0]).map((key) => [key, key])),
    };
    for (const step of [2, 3]) {
      const save = await request.put(url, {
        headers,
        data: {
          expectedTaskId: task.id,
          expectedVersion: task.version,
          step,
          configuration,
          selectedRowNumbers: [],
        },
      });
      expect(save.ok(), await save.text()).toBeTruthy();
      task = (await save.json()).data;
    }
    const batch = task.batch;
    if (!batch) throw new Error('设备预检未返回批次');
    if (expectedError) {
      expect(batch.failedRows).toBe(rows.length);
      for (const row of batch.rows) expect(row.errorsJson).toMatch(expectedError);
      return batch.rows.map((row) => row.errorsJson).join();
    }
    expect(batch.validRows, JSON.stringify(batch.rows)).toBe(rows.length);
    const response = await request.post(root + '/imports/' + batch.batchId + '/confirm', {
      headers,
      data: { selectedRowNumbers: batch.rows.map((row) => row.rowNumber) },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    confirmed = true;
    expect((await response.json()).data.importedRows).toBe(rows.length);
  } finally {
    if (!confirmed) {
      const discarded = await request.delete(url, {
        headers,
        params: { expectedTaskId: task.id, expectedVersion: task.version },
      });
      expect(discarded.ok(), await discarded.text()).toBeTruthy();
    }
  }
}
