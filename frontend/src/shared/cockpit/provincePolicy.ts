import { canonical } from './provinces.ts';

/** 返回展示这批数据所需的请求省名。与请求不一致时只能重查。 */
export function resolveProvince(names: readonly string[] | undefined, requested: string) {
  if (
    !Array.isArray(names) ||
    !names.length ||
    names.some((name) => typeof name !== 'string' || !name.trim())
  )
    throw new Error('当前账号没有可查看的授权省分');
  if (requested && !names.includes(requested)) throw new Error('所选省分已不在授权范围内');
  return names.length === 1 ? (names[0] as string) : requested;
}

export function provinceEnabled(selected: string, name: string) {
  return !selected || canonical(selected) === canonical(name);
}
