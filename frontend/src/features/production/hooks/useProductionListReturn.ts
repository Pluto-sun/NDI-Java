import { useLocation, useSearchParams } from 'react-router-dom';

export function useProductionListReturn() {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const stateSearch =
    typeof state === 'object' && state !== null && 'listSearch' in state
      ? (state as { listSearch?: unknown }).listSearch
      : undefined;
  const listSearch = params.get('from') ?? stateSearch;
  return typeof listSearch === 'string' && listSearch
    ? '/scheduling?' + listSearch.replace(/^\?/, '')
    : '/scheduling';
}
