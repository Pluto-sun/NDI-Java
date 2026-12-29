import type { Status, Category } from './types';
export const categories: Record<Category, string> = { BUG: 'Bug 反馈', SUGGESTION: '功能建议' };
export const statuses: { value: NonNullable<Status>; label: string }[] = [
  { value: 'EVALUATING', label: '评估中' },
  { value: 'ADOPTED', label: '已采纳' },
  { value: 'RESOLVED', label: '已解决' },
  { value: 'REJECTED', label: '未采纳' },
];
export function handleBody(versionNo: number, status: Status, adminReply?: string) {
  return {
    versionNo,
    status,
    ...(adminReply === undefined ? {} : { adminReply: adminReply.trim() || null }),
  };
}
export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
export function validateImage(file: Pick<File, 'type' | 'size'>, count: number) {
  if (count >= 5) return '最多上传 5 张图片';
  if (!imageTypes.includes(file.type)) return '仅支持 PNG、JPG、JPEG、WebP 图片';
  return file.size > 0 && file.size <= 5242880 ? '' : '图片不能为空且不能超过 5 MB';
}
export function time(value: string) {
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}
export function errorText(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请重试';
}
