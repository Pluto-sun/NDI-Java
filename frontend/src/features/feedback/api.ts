import { requestAt, jsonBody, type Page } from '../../shared/api/http';
import {
  uploadFileWithPresignedIntent,
  type PresignedUploadTarget,
} from '../../shared/api/uploadToPresignedUrl';
import type { AdminFeedback, Feedback, Status, Screenshot, Category } from './types';
import { handleBody } from './rules';
const user = '/api/v1/feedback',
  admin = '/api/v1/admin/feedback';
const post = { method: 'POST' };
export const reserve = () => requestAt<{ id: string }>(user, '/uploads', post);
export const remove = (id: string, image: string) =>
  requestAt<void>(user, `/uploads/${id}/images/${image}`, { method: 'DELETE' });
export async function upload(id: string, file: File) {
  const path = `/uploads/${id}/images`;
  let started: string | undefined;
  try {
    const { result } = await uploadFileWithPresignedIntent({
      file,
      beginUpload: async (sha256Hex) => {
        const intent = await requestAt<PresignedUploadTarget & { documentId: string }>(user, path, {
          ...post,
          ...jsonBody({
            originalName: file.name,
            byteSize: file.size,
            mediaType: file.type,
            sha256Hex,
          }),
        });
        started = intent.documentId;
        return intent;
      },
      completeUpload: ({ documentId }) =>
        requestAt<Screenshot>(user, path + '/' + documentId + '/complete', post),
    });
    return result;
  } catch (error) {
    if (started) await remove(id, started).catch(() => {});
    throw error;
  }
}
export const submit = (category: Category, content: string, pagePath: string, uploadId?: string) =>
  requestAt<Feedback>(user, '', {
    ...post,
    ...jsonBody({ category, content: content.trim(), pagePath, uploadId }),
  });
export const mine = (query: URLSearchParams, signal: AbortSignal) =>
  requestAt<Page<Feedback>>(user, '?' + query, { signal });
export const myDetail = (id: string, signal: AbortSignal) =>
  requestAt<Feedback>(user, '/' + id, { signal });
export const list = (query: URLSearchParams, signal: AbortSignal) =>
  requestAt<Page<AdminFeedback>>(admin, '?' + query, { signal });
export const detail = (id: string) => requestAt<AdminFeedback>(admin, '/' + id);
export const download = (id: string, image: string, management: boolean, signal?: AbortSignal) =>
  requestAt<{ downloadUrl: string }>(management ? admin : user, `/${id}/images/${image}/download`, {
    signal,
  });
export const handle = (row: AdminFeedback, status: Status, reply?: string) =>
  requestAt<AdminFeedback>(admin, '/' + row.id, {
    method: 'PATCH',
    ...jsonBody(handleBody(row.versionNo, status, reply)),
  });
export const destroy = (row: AdminFeedback) =>
  requestAt<void>(admin, '/' + row.id + '?versionNo=' + row.versionNo, { method: 'DELETE' });
