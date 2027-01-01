export type ImageRule = (file: Pick<File, 'size' | 'type'>, count: number) => string;
export const photoTypes = ['image/png', 'image/jpeg'];
export function photoRule(maxMB: number, limit?: 1): ImageRule {
  return (file, count) => {
    if (limit && count >= limit) return '仅支持 1 张截图，请先移除待传图片再选择';
    if (!photoTypes.includes(file.type)) return '仅支持 PNG 或 JPEG 图片';
    return file.size > 0 && file.size <= maxMB * 1024 * 1024
      ? ''
      : `图片不能为空且不能超过 ${maxMB} MB`;
  };
}
export function prepareImages(files: File[], count: number, validate: ImageRule) {
  if (!files.length) throw new Error('请提供图片文件');
  return files.map((file, index) => {
    const reason = validate(file, count + index);
    if (reason) throw new Error(reason);
    if (file.name.trim()) return file;
    const ext = file.type === 'image/jpeg' ? 'jpg' : file.type.slice(6);
    return new File([file], `截图-${Date.now()}-${index + 1}.${ext}`, { type: file.type });
  });
}
