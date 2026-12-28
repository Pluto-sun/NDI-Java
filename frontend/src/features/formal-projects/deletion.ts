import type { FormalDeletionPreview, FormalProjectFilter } from './types';

export function query(filter: FormalProjectFilter) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) {
    const paramKey = key === 'province' ? 'provinceId' : key === 'industry' ? 'industryCode' : key;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item) params.append(paramKey, item);
      }
    } else if (value) {
      params.set(paramKey, value);
    }
  }
  return params;
}

export function deletionQuery({ sortField, sortDirection, ...applied }: FormalProjectFilter) {
  const params = query(applied);
  return [...params.values()].some((value) => value.trim()) ? params.toString() : '';
}

export function mayDeleteFiltered(admin: boolean, view: boolean, remove: boolean) {
  return admin && view && remove;
}

export function previewState(preview: FormalDeletionPreview, now: number) {
  if (!preview.total) return 'empty';
  if (preview.completed || preview.pending) return 'blocked';
  if (!preview.token || !preview.expiresAt || !(Date.parse(preview.expiresAt) > now))
    return 'expired';
  return 'ready';
}

export function takeConfirmation(
  preview: FormalDeletionPreview,
  confirmation: string,
  used: { current: boolean },
  now: number,
) {
  if (used.current || confirmation !== '确认删除' || previewState(preview, now) !== 'ready') return;
  used.current = true;
  return preview.token;
}
