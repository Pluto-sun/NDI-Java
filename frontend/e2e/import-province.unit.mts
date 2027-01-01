import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inlineRequire } from './inline-antd.mjs';
import { build, frontendRoot } from './support/unitBuild.mts';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
test('导入背景列表、省市归一、行修订和权限错误', async () => {
  // Render the actual row dialog inline on Node, without a browser portal target.

  const { outputFiles } = await build({
    stdin: {
      contents: `export * from './src/shared/imports/ImportRowDialog';
      export { LedgerRouteModal } from './src/shared/ui/LedgerRouteModal';
      export { ImportWizardPage } from './src/shared/imports/ImportWizardPage';
      export { MemoryRouter } from 'react-router-dom';
      export * from './src/shared/imports/context';
      export * from './src/shared/imports/importWizard';
      export * from './src/features/revenue/sourceOptions';
      export { projectsApi } from './src/shared/projects/api';
      export { productionApi } from './src/features/production/api';
      export { revenueApi } from './src/features/revenue/api';
      export { searchSelectOptions } from './src/shared/ui/Select';`,
      resolveDir: frontendRoot,
    },
    loader: { '.css': 'empty' },
    jsx: 'automatic',
    packages: 'external',
    platform: 'node',
    bundle: true,
    write: false,
  });
  const selects = new Map();
  const output = {};
  const requests = [];
  let respond;
  new Function('require', 'module', 'document', 'sessionStorage', 'fetch', outputFiles[0].text)(
    inlineRequire(selects),
    output,
    { body: {} },
    { getItem: () => null },
    (url, init) => {
      requests.push({ url, init });
      return new Promise((resolve) => {
        respond = resolve;
      });
    },
  );

  const api = output.exports;
  const wizard = h(api.ImportWizardPage, {
    config: { title: '项目', backTo: '/projects', api: {} },
  });
  const modal = h(
    api.LedgerRouteModal,
    {
      contentOwnsModal: true,
      title: '项目导入',
      fallbackPath: '/projects',
      background: h('div', null, '背景列表'),
    },
    wizard,
  );
  const modalHtml = renderToStaticMarkup(h(api.MemoryRouter, null, modal));
  assert.match(modalHtml, /role="dialog"/);
  assert.match(modalHtml, /背景列表/);

  const names = ['吉林省', '广西壮族自治区', '北京市'];
  const config = {
    province: { field: '省分', secondaryField: '协作省份', names, cityField: '地市' },
    amountFields: [],
    fieldOptions: (field, values) => {
      if (field === '地市') return values.省分 === '吉林省' ? ['长春市', '吉林市'] : [];
      if (['省分', '协作省份'].includes(field)) return names;
    },
  };
  function render(cells, settings = config, errors = []) {
    selects.clear();
    return renderToStaticMarkup(
      h(
        api.ImportWizardProvider,
        { value: settings },
        h(api.ImportRowDialog, {
          batchId: 'batch',
          mode: 'edit',
          fieldOrder: Object.keys(cells),
          row: {
            sourceCellsJson: JSON.stringify(cells),
            rowNumber: 3,
            revisionNo: 7,
            errorsJson: JSON.stringify(errors),
          },
        }),
      ),
    );
  }
  render(
    { 行业版产品: '钢铁版' },
    { ...config, templateKey: 'OPPORTUNITIES', fieldOptions: () => ['', '其他'] },
  );
  assert.deepEqual(
    selects.get('行业版产品').options.map((item) => item.value),
    ['', '其他'],
  );
  const row = { 省分: '吉林', 地市: '长春市', 协作省份: '广西', 省分负责人: '北京' };
  const html = render(row);
  for (const [field, expected] of Object.entries({
    省分: '吉林省',
    协作省份: '广西壮族自治区',
    地市: '长春市',
  })) {
    const { value, options } = selects.get(field);
    assert.equal(value, expected);
    assert.ok(options.some((item) => item.value === expected));
    assert.ok(html.includes('>' + expected + '<'));
  }
  assert.deepEqual(
    selects.get('地市').options.map((item) => item.value),
    ['长春市', '吉林市'],
  );
  assert.match(html, /<input(?=[^>]*type="text")(?=[^>]*aria-label="省分负责人")[^>]*value="北京"/);
  assert.match(html, /data-testid="import-group-title">字段信息<\/span>/);
  const invalid = render(
    { 省分: '吉林', 地市: '南宁市', 客户需求: '需求原文', 应用场景: '' },
    {
      ...config,
      multipleFieldOptions: (field) =>
        field === '应用场景' ? [{ code: 'a', label: '场景' }] : undefined,
    },
    ['省分和地市不匹配', '应用场景无效', '金额合计超过项目总金额', '行号无法识别'],
  );
  assert.match(invalid, /<textarea[^>]*aria-label="客户需求"[^>]*>需求原文<\/textarea>/);
  assert.match(invalid, /<li>金额合计超过项目总金额<\/li><li>行号无法识别<\/li>/);
  for (const field of ['省分', '地市', '应用场景']) {
    const label = invalid
      .split('data-testid="import-field"')
      .slice(1)
      .find((part) => part.includes('aria-label="' + field + '"'));
    assert.ok(label, field);
    assert.equal(selects.get(field)['aria-invalid'], true);
    assert.match(label, /aria-invalid="true"/);
    assert.ok(label.includes('aria-label="' + field + '"'), field + ' 错误提示不改变控件名称');
    const error = field === '应用场景' ? '应用场景无效' : '省分和地市不匹配';
    assert.match(label, new RegExp('role="alert"[^>]*>' + error + '</span>'));
  }

  for (const raw of ['吉', '吉淋', '浙江省', '吉林']) {
    const settings =
      raw === '吉林'
        ? { ...config, province: { ...config.province, names: [] }, fieldOptions: () => [] }
        : config;
    const unmatched = render({ 省分: raw }, settings);
    const { value, options } = selects.get('省分');
    assert.equal(value, raw);
    assert.ok(unmatched.includes('>' + raw + '<'));
    assert.ok(!options.some((item) => item.value === raw));
  }

  const revenue = {
    provinces: [
      { id: '1', name: '同名省' },
      { id: '2', name: '同名市' },
    ],
    cities: [
      { provinceId: '1', name: '甲市' },
      { provinceId: '2', name: '乙市' },
    ],
    fixedOrganizations: { 数科: '联通数字科技有限公司本部' },
  };
  assert.deepEqual(
    api.sourceFieldOptions('地市/组织名称', { 省份名称: '同名' }, revenue, 'import'),
    [''],
  );
  assert.deepEqual(
    api.sourceFieldOptions('地市/组织名称', { 省份名称: '同名市' }, revenue, 'import'),
    ['', '乙市'],
  );
  assert.deepEqual(
    api.sourceFieldOptions('地市/组织名称', { 省份名称: '数科' }, revenue, 'import'),
    ['联通数字科技有限公司本部'],
  );

  const source = { sourceCellsJson: JSON.stringify(row), rowNumber: 3, revisionNo: 7 };
  const opened = api.editImportCells(source.sourceCellsJson, config);
  assert.deepEqual(api.importRowChanges(source, opened), {
    省分: '吉林省',
    协作省份: '广西壮族自治区',
  });
  assert.equal(api.changeImportCell(config, opened, '省分', '北京市').地市, '');
  assert.equal(api.changeImportCell(config, opened, '省分', '吉林省').地市, '长春市');
  assert.equal(api.changeImportCell(config, opened, '协作省份', '北京市').地市, '长春市');
  assert.deepEqual(api.editImportCells(JSON.stringify({ 省分: '北京' }), config), {
    省分: '北京市',
  });
  assert.deepEqual(api.editImportCells(source.sourceCellsJson, config), opened);
  assert.deepEqual(JSON.parse(source.sourceCellsJson), row);

  function normalize(value, names, options = names) {
    return api.editImportCells(JSON.stringify({ 省分: value }), {
      province: { field: '省分', names },
      fieldOptions: () => options,
    }).省分;
  }
  for (const [short, full] of [
    ['新疆', '新疆维吾尔自治区'],
    ['内蒙古', '内蒙古自治区'],
    ['香港', '香港特别行政区'],
    ['宁夏', '宁夏回族自治区'],
    [' 广西 ', '广西壮族自治区'],
    ['吉林市', '吉林省'],
  ])
    assert.equal(normalize(short, [full]), full);
  for (const value of ['吉', '吉淋', '浙江', '省', '', '  '])
    assert.equal(normalize(value, names), value);
  assert.equal(normalize('同名', ['同名市', '同名省']), '同名');
  assert.equal(normalize('同名市', ['同名市', '同名省']), '同名市');
  assert.equal(normalize('吉林', names, []), '吉林');
  assert.equal(normalize('吉林', [], names), '吉林');
  assert.equal(normalize('宁夏', names, [...names, '宁夏市']), '宁夏');
  assert.equal(normalize('数科', ['数科市'], ['数科市', '数科']), '数科');
  assert.equal(normalize('具体组织', names, [...names, '具体组织']), '具体组织');

  const options = [
    { label: '吉', hidden: true, disabled: true },
    ...names.map((label) => ({ label })),
  ];
  const search = (term) => api.searchSelectOptions(options, term, true).map(({ index }) => index);
  assert.deepEqual(search('吉'), [1]);
  assert.deepEqual(search('吉淋'), []);
  assert.deepEqual(search(''), [1, 2, 3]);
  assert.deepEqual(search('北京'), [3]);
  assert.equal(api.searchSelectOptions(options, '', false).length, 4);

  for (const [load, url] of [
    [api.projectsApi.importReference, '/api/v1/projects/reference-data?purpose=import'],
    [api.projectsApi.adminReferenceData, '/api/v1/projects/admin/reference-data'],
    [api.productionApi.importReference, '/api/v1/production/plans/reference-data?purpose=import'],
    [api.revenueApi.importReference, '/api/v1/revenue/entries/reference-data?purpose=import'],
  ]) {
    const pending = load();
    assert.equal(requests.shift().url, url);
    respond(Response.json({ code: 'OK', data: { provinces: [], cities: [] } }));
    assert.deepEqual(await pending, { provinces: [], cities: [] });
    const denied = load();
    assert.equal(requests.shift().url, url);
    respond(Response.json({ code: 'DENIED' }, { status: 403 }));
    await assert.rejects(denied, { status: 403 });
    assert.equal(requests.length, 0);
  }

  const revision = api.projectsApi.reviseImportRow(
    'batch',
    source.rowNumber,
    source.revisionNo,
    api.importRowChanges(source, opened),
  );
  const { url, init } = requests.shift();
  assert.equal(url, '/api/v1/projects/imports/batch/rows/3');
  assert.equal(init.method, 'PUT');
  assert.deepEqual(JSON.parse(init.body), {
    expectedRevision: 7,
    changes: { 省分: '吉林省', 协作省份: '广西壮族自治区' },
  });
  respond(Response.json({ code: 'OK', data: {} }));
  await revision;
});
