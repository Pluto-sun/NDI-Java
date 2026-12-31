import { matchPath } from 'react-router-dom';
import { projectsApi } from '../shared/projects/api';
import { productionApi } from '../features/production/api';
import { revenueApi } from '../features/revenue/api';
import type { CurrentProjectUser } from '../shared/types';
import { requestAt } from '../shared/api/http';
import { pageTitle } from './pageTitle';

export const home = '/projects';
const logoutKey = 'ndi.logout-destination';

export function rememberLogout(userId: string, path: string) {
  sessionStorage.setItem(logoutKey, JSON.stringify({ userId, path }));
}

export function takeLogoutDestination(): { userId: string; path: string } | null {
  const stored = sessionStorage.getItem(logoutKey);
  sessionStorage.removeItem(logoutKey);
  if (!stored) return null;
  try {
    const value = JSON.parse(stored);
    return typeof value?.userId === 'string' && typeof value.path === 'string' ? value : null;
  } catch {
    return null;
  }
}

export async function resumeDestination(user: CurrentProjectUser, path: string) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return home;
  const { pathname } = new URL(path, window.location.origin);
  if (matchPath('/capability/gewu/:id?', pathname)) return '/capability/gewu-devices';
  if (!pageTitle(pathname)) return home;
  if (pathname.startsWith('/admin/') && !user.roleCodes.includes('SYSTEM_ADMIN')) return home;
  const canCreate = user.permissions.includes('opportunities:create');
  const canImport = user.permissions.includes('opportunities:import');
  try {
    if (pathname === '/projects/new') {
      const edit = new URL(path, window.location.origin).searchParams.get('edit');
      if (edit)
        return (
          await requestAt<{ canEdit: boolean }>(
            '/api/v1/formal-projects',
            '/' + encodeURIComponent(edit),
          )
        ).canEdit
          ? path
          : home;
      return user.permissions.includes('projects:create') ? path : home;
    }
    if (pathname === '/projects/import')
      return user.permissions.includes('projects:import') ? path : home;
    const formal = matchPath('/projects/:id', pathname)?.params.id;
    if (formal) await requestAt('/api/v1/formal-projects', '/' + encodeURIComponent(formal));
    if (pathname === '/opportunities') await projectsApi.list({ page: 0 });
    if (pathname === '/opportunities/new') return canCreate ? path : home;
    if (pathname === '/opportunities/import') {
      if (!canImport) return home;
      await projectsApi.importTask();
    } else if (pathname === '/scheduling/new' || pathname === '/scheduling/import') {
      if (!(await productionApi.reference()).writable) return home;
    } else if (pathname === '/scheduling') {
      await productionApi.reference();
    } else if (pathname === '/revenue/new' || pathname === '/revenue/import') {
      if (!(await revenueApi.reference()).canCreate) return home;
    } else if (pathname === '/revenue') {
      await revenueApi.reference();
    } else {
      const project = matchPath('/opportunities/:id', pathname)?.params.id;
      const approval = matchPath('/approvals/:id', pathname)?.params.id;
      const revenue = matchPath('/revenue/:id', pathname)?.params.id;
      const capability = matchPath('/capability/:kind/:id?', pathname)?.params;
      if (project) await projectsApi.detail(project);
      if (approval) await projectsApi.approval(approval);
      if (revenue) await revenueApi.detail(revenue);
      if (capability?.kind) {
        await requestAt(
          '/api/v1/capability/' + capability.kind,
          capability.id && capability.id !== 'import' ? '/' + capability.id : '/reference-data',
        );
      }
    }
    return path;
  } catch {
    return home;
  }
}
