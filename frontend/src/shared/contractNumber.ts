export const stripNumber = (s?: string | null) =>
  s?.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '') ?? '';
export function cleanNumber(s?: string | null) {
  const value = stripNumber(s);
  return value === '--' ? '' : value;
}
export function numberError(contract: string, business: string) {
  if (!contract && !business) return '合同编号与业务号码/项目编号至少填写一项';
  if ([...contract].length > 100 || [...business].length > 100)
    return '合同编号和业务编号各不能超过 100 字符';
}
export const contractRule = {
  validator: (_: unknown, value?: string) => {
    const length = [...stripNumber(value)].length;
    return length && length <= 100
      ? Promise.resolve()
      : Promise.reject(new Error('请输入 1 至 100 个字符的合同编号'));
  },
};
