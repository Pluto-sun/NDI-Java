import test from 'node:test';
import assert from 'node:assert/strict';
import { schedulingRows, nationalRows } from '../src/shared/cockpit/provinces.ts';

test('排产只用账号内省分，补全名称、零值并按计收降序，冲减排在零后', () => {
  const row = (name: string, recognized: string, province = true) => ({
    name,
    province,
    total: { planned: '10', recognized, rate: null },
  });
  const rows = schedulingRows([
    row('新疆', '-1'),
    row('广州', '200', false),
    row('北京', '0'),
    row('广东', '9'),
    row('天津市', '99', false),
  ]);
  assert.equal(rows.length, 31);
  assert.equal(rows[0].name, '广东省');
  assert.equal(rows[0].rate, 90);
  assert.equal(rows.at(-1)?.name, '新疆维吾尔自治区');
  assert.equal(rows.find((r) => r.name === '天津市')?.planned, '0');
  assert.equal(rows.find((r) => r.name === '北京市')?.rate, 0);
});
test('计收全国序列独立于地区明细，排除非地理组织和港澳台', () => {
  const row = (name: string, total: string, geographic = true) => ({
    name,
    geographic,
    total: { total },
  });
  const snapshot = {
    regions: [row('北京', '999')],
    nationalProvinces: [
      row('广西', '0'),
      row('香港', '900'),
      row('上海', '123', false),
      row('宁夏', '12'),
    ],
  };
  const rows = nationalRows(snapshot);
  assert.equal(new Set(rows.map((r) => r.name)).size, 31);
  assert.equal(rows[0].name, '宁夏回族自治区');
  assert.equal(rows[0].recognized, '12');
  assert.equal(rows.find((r) => r.name === '北京市')?.recognized, '0');
});
