import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImportTemplateSavePayload,
  toTemplateFieldNotes,
  type ImportTemplateConfig,
} from '../src/shared/imports/importTemplateState.ts';

const sampleTemplate: ImportTemplateConfig = {
  templateKey: 'FORMAL_PROJECTS',
  title: '正式项目导入',
  routeHint: '/projects/import',
  version: 3,
  fields: [
    {
      fieldKey: '统一项目名称',
      label: '统一项目名称',
      requirement: 'REQUIRED',
      enabled: false,
      locked: true,
      customNote: '  与合同全称一致  ',
    },
    {
      fieldKey: '客户所属行业',
      label: '客户所属行业',
      requirement: 'OPTIONAL',
      enabled: false,
      locked: false,
      customNote: '隐藏字段不应出现在备注区',
    },
    {
      fieldKey: '备注',
      label: '备注',
      requirement: 'OPTIONAL',
      enabled: true,
      locked: false,
      customNote: '   ',
    },
    {
      fieldKey: '归属地市',
      label: '归属地市',
      requirement: 'CONDITIONAL',
      enabled: true,
      locked: false,
      customNote: ' 地市级项目必填 ',
    },
  ],
};

test('保存入参强制锁定字段为启用并裁剪备注首尾空白', () => {
  const payload = buildImportTemplateSavePayload(sampleTemplate.fields, sampleTemplate.version);
  assert.equal(payload.version, 3);
  assert.deepEqual(payload.fields, [
    { fieldKey: '统一项目名称', enabled: true, customNote: '与合同全称一致' },
    { fieldKey: '客户所属行业', enabled: false, customNote: '隐藏字段不应出现在备注区' },
    { fieldKey: '备注', enabled: true, customNote: '' },
    { fieldKey: '归属地市', enabled: true, customNote: '地市级项目必填' },
  ]);
});

test('自定义备注转换仅保留已启用且非空备注字段', () => {
  const notes = toTemplateFieldNotes({
    ...sampleTemplate,
    fields: sampleTemplate.fields.map((field) =>
      field.locked ? { ...field, enabled: true } : field,
    ),
  });
  assert.deepEqual(notes, [
    { label: '统一项目名称', requirement: 'REQUIRED', customNote: '与合同全称一致' },
    { label: '归属地市', requirement: 'CONDITIONAL', customNote: '地市级项目必填' },
  ]);
  assert.deepEqual(toTemplateFieldNotes(null), []);
});
