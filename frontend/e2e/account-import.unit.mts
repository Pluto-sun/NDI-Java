import test from 'node:test';
import assert from 'node:assert/strict';
import { accountOptions, passwordError } from '../src/features/admin/accountImport.ts';
import {
  selectedFor,
  suggestMapping,
  changeImportCell,
  editImportCells,
} from '../src/shared/imports/importWizard.ts';
import {
  headerLevel,
  buildImportTemplateSavePayload,
  type ImportTemplateFieldConfig,
} from '../src/shared/imports/importTemplateState.ts';

test('初始密码以原值比较且限制长度与空白', () => {
  for (const n of [0, 5, 129]) assert.ok(passwordError('a'.repeat(n), 'a'.repeat(n)));
  for (const n of [6, 128]) assert.equal(passwordError('a'.repeat(n), 'a'.repeat(n)), '');
  assert.ok(passwordError('      ', '      '));
  assert.ok(passwordError(' abcdef', 'abcdef'));
});
test('六列按中文标题匹配，允许乱序', () => {
  const expected = {
    loginName: '登录名',
    displayName: '姓名',
    roleCodes: '角色',
    province: '所属省分',
    city: '所属地市',
    email: '邮箱',
  };
  assert.deepEqual(
    suggestMapping(Object.keys(expected), Object.values(expected).reverse()),
    expected,
  );
});
test('账号模板显隐锁定，仅邮箱提交配置必填', () => {
  const fields: ImportTemplateFieldConfig[] = [
    'loginName',
    'displayName',
    'roleCodes',
    'province',
    'city',
    'email',
  ].map((fieldKey) => ({
    fieldKey,
    label: fieldKey,
    enabled: false,
    locked: true,
    customNote: '',
    requirement: 'OPTIONAL',
    configuredRequired: true,
  }));
  const payload = buildImportTemplateSavePayload(fields, 2, 'ACCOUNTS');
  assert.ok(payload.fields.every((f) => f.enabled));
  assert.deepEqual(
    payload.fields.filter((f) => f.configuredRequired !== undefined).map((f) => f.fieldKey),
    ['email'],
  );
});
test('简称归一、换省清市、排除遗留地市与系统管理员', () => {
  const config = {
    api: {} as import('../src/shared/imports/context').ImportWizardApi,
    title: '账号',
    backTo: '/admin/accounts',
    amountFields: [],
    noDuplicateMessage: '',
    uploadHint: '',
    previewHint: '',
    ...accountOptions({
      provinces: [{ id: 'p', name: '广东省' }],
      cities: [
        { id: 'c', name: '广州市', provinceId: 'p' },
        { id: 'x', name: '历史', provinceId: 'p', legacyMunicipalityCity: true },
      ],
      roles: [
        { code: 'SYSTEM_ADMIN', label: '系统管理员', scope: 'NATIONAL' },
        { code: 'DS_TECH', label: '数科', scope: 'NATIONAL' },
      ],
    }),
  };
  const cells = editImportCells('{"province":"广东","city":"广州市"}', config);
  assert.equal(cells.province, '广东省');
  assert.deepEqual(config.fieldOptions('city', cells), ['', '广州市']);
  assert.equal(changeImportCell(config, cells, 'province', '广西').city, '');
  assert.deepEqual(
    config.multipleFieldOptions('roleCodes')?.map((r) => r.label),
    ['数科'],
  );
});
test('警告行可选，失败行不可选，恢复时保留部分勾选', () => {
  const batch = {
    batchId: 'batch',
    status: 'PREVIEWED',
    totalRows: 3,
    validRows: 2,
    failedRows: 1,
    skippedRows: 0,
    importedRows: 0,
    confirmedAt: null,
    rows: [
      { status: 'READY', rowNumber: 3, warnings: ['忽略省市'] },
      { status: 'FAILED', rowNumber: 4 },
      { status: 'READY', rowNumber: 5 },
    ].map((row) => ({
      ...row,
      nameReview: null,
      revisionNo: 0,
      sourceCellsJson: null,
      errorsJson: '[]',
    })),
  };
  const task = {
    id: 'task',
    version: 2,
    step: 3 as const,
    fileName: 'test.xlsx',
    inspection: { fileName: 'test.xlsx', fields: [], sheets: [] },
    configuration: { sheetName: null, headerRowNo: null, fieldMapping: {} },
    updatedAt: '',
    fieldRules: [],
    batch,
    selectedRows: [3, 4],
  };
  assert.deepEqual([...selectedFor(task)], [3]);
});
test('省市不使用邮箱配置必填色', () => {
  assert.equal(
    headerLevel('ACCOUNTS', {
      label: '所属省分',
      enabled: true,
      locked: true,
      customNote: '',
      fieldKey: 'province',
      requirement: 'CONDITIONAL',
    }),
    'OPTIONAL',
  );
  assert.equal(
    headerLevel('ACCOUNTS', {
      label: '邮箱',
      enabled: true,
      locked: true,
      customNote: '',
      fieldKey: 'email',
      requirement: 'OPTIONAL',
      configuredRequired: true,
    }),
    'CONDITIONAL',
  );
});
