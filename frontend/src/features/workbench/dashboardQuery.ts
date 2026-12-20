import type { DashboardFilter } from './dashboardApi';
export function query(filter: DashboardFilter) {
  const params = new URLSearchParams();
  Object.entries(filter).forEach(([key, value]) => {
    if (value !== '' && value !== undefined) params.set(key, String(value));
  });
  return params;
}
