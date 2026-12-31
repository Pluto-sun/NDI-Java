export function canCloseMask(dirty: boolean, busy: boolean) {
  return !dirty && !busy;
}
// Optional fields may be absent until the first edit. Keep false and zero distinct.
export function formSnapshot(value: unknown): string {
  return (
    JSON.stringify(value, (_, field: unknown) => {
      if (field === '' || field == null) return undefined;
      if (typeof field !== 'object' || Array.isArray(field)) return field;
      return Object.fromEntries(Object.entries(field).sort(([a], [b]) => a.localeCompare(b)));
    }) ?? ''
  );
}
export function shouldBlockHistory(action: string, guards: Iterable<() => boolean>) {
  return action === 'POP' && Array.from(guards).some((check) => check());
}
