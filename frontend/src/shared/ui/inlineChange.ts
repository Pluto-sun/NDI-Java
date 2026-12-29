// undefined 表示沿用受控值，null 表示用户主动清空。
export function createInlineChange<T>(
  preview: (value: T | null | undefined) => void,
  report: (message: string) => void,
) {
  let pending = false;
  return async (next: T | null, save: (value: T | null) => Promise<void>) => {
    if (pending) return;
    pending = true;
    preview(next);
    try {
      await save(next);
    } catch (error) {
      report(error instanceof Error ? error.message : '保存失败，请重试');
    } finally {
      preview(undefined);
      pending = false;
    }
  };
}
