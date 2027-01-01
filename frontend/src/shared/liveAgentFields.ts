// 仅用于已上线智能体。开发中的「是否计收」仍可填写。
export const retiredLiveFields = [
  '是否计收',
  '是否在计收表中出现',
  '是否在子辉的计收表出现',
  '是否同步到计收表',
];
export const isLiveField = (field: string) => !retiredLiveFields.includes(field);
export function liveValues<T>(values: Record<string, T>) {
  return Object.fromEntries(Object.entries(values).filter(([key]) => isLiveField(key)));
}
export function currentLiveReference<
  T extends { fields: string[]; required: string[]; options: Record<string, string[]> },
>(ref: T) {
  return {
    ...ref,
    fields: ref.fields.filter(isLiveField),
    required: ref.required.filter(isLiveField),
    options: liveValues(ref.options),
  };
}
