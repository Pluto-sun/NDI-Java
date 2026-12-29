import { sha256Hex } from '../util/crypto';

export interface PresignedUploadTarget {
  method: string;
  uploadUrl: string;
  requiredHeaders?: Record<string, string>;
}

/** 计算待上传文件的 SHA-256 十六进制摘要，与 MinIO 预签名直传校验契约保持一致。 */
export async function computeFileSha256Hex(file: Blob): Promise<string> {
  const bytes = await file.arrayBuffer();
  return sha256Hex(bytes);
}

/** 通过 MinIO 预签名 URL 直传文件内容（不携带平台会话 Cookie / CSRF）。 */
export async function uploadToPresignedUrl(
  target: PresignedUploadTarget,
  body: Blob | ArrayBuffer,
  options?: { signal?: AbortSignal },
): Promise<void> {
  const response = await fetch(target.uploadUrl, {
    method: target.method,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    headers: target.requiredHeaders,
    body,
    signal: options?.signal,
  });
  if (!response.ok) {
    throw new Error(`对象存储上传失败（${response.status}）`);
  }
}

export interface PresignedUploadFlowParams<TIntent extends PresignedUploadTarget, TResult = void> {
  file: Blob;
  beginUpload: (fileSha256Hex: string) => Promise<TIntent>;
  completeUpload: (intent: TIntent) => Promise<TResult>;
  signal?: AbortSignal;
}

/** 封装完整的「计算 SHA-256 -> 申请预签名 -> 直传 MinIO -> 完成校验」流程。 */
export async function uploadFileWithPresignedIntent<
  TIntent extends PresignedUploadTarget,
  TResult = void,
>({
  file,
  beginUpload,
  completeUpload,
  signal,
}: PresignedUploadFlowParams<TIntent, TResult>): Promise<{
  intent: TIntent;
  sha256Hex: string;
  result: TResult;
}> {
  const digest = await computeFileSha256Hex(file);
  const intent = await beginUpload(digest);
  await uploadToPresignedUrl(intent, file, { signal });
  const result = await completeUpload(intent);
  return { intent, sha256Hex: digest, result };
}
