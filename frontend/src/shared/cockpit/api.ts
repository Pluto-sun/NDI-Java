import { projectsApi as api } from '../projects/api';
const {
  overview,
  breakdown,
  map,
  mapBoundary,
  monthly,
  stageTrend,
  recentActivities,
  attribution,
} = api;
export const projectsApi = {
  overview,
  breakdown,
  map,
  mapBoundary,
  monthly,
  stageTrend,
  recentActivities,
  attribution,
} as const;
