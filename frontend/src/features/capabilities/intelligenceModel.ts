export const intelligenceTitles = {
  wangwu: '万悟部署情况',
  'agents-live': '已上线智能体指标追踪',
  'agents-development': '开发中智能体指标追踪',
};
export type Kind = keyof typeof intelligenceTitles;
export type Fields = Record<string, string>;
export interface Entry {
  id: string;
  provinceId: string;
  fields: Fields;
  version: number;
  promotionAllowed?: boolean;
  updatedAt: string;
}
export interface Reference {
  provinces: { id: string; name: string }[];
  fields: string[];
  required: string[];
  options: Record<string, string[]>;
  months: string[];
}
export interface Token {
  id: string;
  month: string;
  amount: string;
  screenshotId: string | null;
}

export const base = (kind: Kind) => '/capability/' + kind;
export const root = (kind: Kind) => '/api/v1' + base(kind);
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : '操作失败，请重试';
export const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export const timestamp = (value: string) => dateFormat.format(new Date(value));

export function display(field: string, value?: string) {
  return value ? value + (field === '开发进度' ? '%' : '') : '—';
}
