import { projectsApi } from './api';

export async function openProjectDocument(projectId: string, documentId: string): Promise<void> {
  // 在用户点击时先创建窗口，避免预签名地址请求完成后被浏览器拦截。
  const preview = window.open('', '_blank');
  if (preview) preview.opener = null;
  try {
    const { downloadUrl } = await projectsApi.downloadUrl(projectId, documentId);
    // about:blank 新窗口没有可用的源地址，按发起页面解析根路径，并保留旧绝对链接。
    const target = new URL(downloadUrl, window.location.origin);
    if (!['http:', 'https:'].includes(target.protocol)) throw new Error('资料预览地址无效');
    if (preview) preview.location.replace(target.href);
    else window.location.assign(target.href);
  } catch (cause) {
    preview?.close();
    throw cause;
  }
}
