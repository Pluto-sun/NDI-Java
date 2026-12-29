import type { AdminConfiguration } from './api';
import type { ImportWizardConfig } from '../../shared/imports/context';

export function passwordError(value: string, repeated: string) {
  if (!value.trim() || value.length < 6 || value.length > 128)
    return '初始默认密码须为 6～128 个字符且不能全为空白';
  return value === repeated ? '' : '两次输入的密码不一致';
}

export function accountOptions({
  provinces,
  cities,
  roles,
}: AdminConfiguration): Required<
  Pick<ImportWizardConfig, 'fieldOptions' | 'multipleFieldOptions' | 'province'>
> {
  const names = provinces.map((p) => p.name);
  return {
    province: { field: 'province', cityField: 'city', names },
    fieldOptions(field, values) {
      if (field === 'province') return ['', ...names];
      if (field !== 'city') return;
      const id = provinces.find((p) => p.name === values.province)?.id;
      return [
        '',
        ...cities
          .filter((c) => c.provinceId === id && !c.legacyMunicipalityCity)
          .map((c) => c.name),
      ];
    },
    multipleFieldOptions: (field) =>
      field === 'roleCodes' ? roles.filter((r) => r.code !== 'SYSTEM_ADMIN') : undefined,
  };
}
