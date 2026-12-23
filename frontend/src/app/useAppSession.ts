import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authApi, type AccountProfile, type AuthenticationMode } from '../features/auth/api';
import { projectsApi } from '../shared/projects/api';
import {
  ApiError,
  SESSION_EXPIRED_EVENT,
  configureSessionMode,
  getActorId,
  setActorId,
} from '../shared/api/http';
import { resetLoginOrder } from '../shared/list-columns/loginOrder';
import type { CurrentProjectUser, ProjectUser, ReferenceData } from '../shared/types';
import {
  home,
  rememberLogout,
  resumeDestination,
  takeLogoutDestination,
} from './sessionDestination';

const emptyReference: ReferenceData = {
  readableProvinceIds: [],
  readableCityIds: [],
  provinces: [],
  cities: [],
  industries: [],
  categories: [],
  stages: [],
  applicationScenarios: [],
};

function verifyCurrentAccount(user: CurrentProjectUser): CurrentProjectUser {
  if (
    !Array.isArray(user.permissions) ||
    !user.permissions.every((key) => typeof key === 'string')
  ) {
    throw new Error('未取得当前角色权限，请重新登录。');
  }
  return user;
}

export async function loadAccountReference(
  user: CurrentProjectUser,
  signal?: AbortSignal,
): Promise<ReferenceData> {
  try {
    if (user.roleCodes.includes('SYSTEM_ADMIN')) {
      return await projectsApi.adminReferenceData(signal);
    }
    if (user.permissions.includes('opportunities:view')) {
      return await projectsApi.referenceData(signal);
    }
    if (user.permissions.includes('cockpit.projects:view')) {
      return await projectsApi.cockpitReferenceData(signal);
    }
    return emptyReference;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 403) return emptyReference;
    throw cause;
  }
}

export function useAppSession() {
  const location = useLocation();
  const navigate = useNavigate();
  const [actors, setActors] = useState<ProjectUser[]>([]);
  const [me, setMe] = useState<CurrentProjectUser | null>(null);
  const actorLoad = useRef<AbortController | null>(null);
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<AuthenticationMode | null>(null);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [message, setMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loginTarget, setLoginTarget] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState('');

  const clearAccount = useCallback((notice = '') => {
    actorLoad.current?.abort();
    resetLoginOrder();
    setActorId(null);
    setMe(null);
    setProfile(null);
    setReference(null);
    setMessage(notice);
  }, []);

  const loadSession = useCallback(
    async (onAuthenticated?: (user: CurrentProjectUser) => Promise<void>) => {
      const user = verifyCurrentAccount(await authApi.me());
      const dictionaries = await loadAccountReference(user);
      await onAuthenticated?.(user);
      setProfile(user);
      setMe(user);
      setReference(dictionaries);
      setError('');
    },
    [],
  );

  const loadAccount = useCallback(async (id: string) => {
    actorLoad.current?.abort();
    const abort = new AbortController();
    actorLoad.current = abort;
    setMe(null);
    setProfile(null);
    setReference(null);
    const restoring = getActorId() === id;
    setActorId(id);
    setError('');
    try {
      const user = verifyCurrentAccount(await projectsApi.me(abort.signal));
      const dictionaries = await loadAccountReference(user, abort.signal);
      if (abort.signal.aborted) return;
      setMe(user);
      setReference(dictionaries);
      setProfile(user);
    } catch (cause) {
      if (!abort.signal.aborted) {
        // Rapid named-tab navigation can cancel fetch before pagehide fires.
        // Keep only the previously selected ID for revalidation on the next load.
        const interrupted =
          cause instanceof ApiError &&
          (cause.code === 'NETWORK_ERROR' || (cause.code === 'HTTP_ERROR' && cause.status === 200));
        if (!restoring || !interrupted) setActorId(null);
        setError(cause instanceof Error ? cause.message : '账号加载失败');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    // A replacement navigation can interrupt account requests before React unmounts.
    // The departing document must not clear the next document's local actor.
    const onPageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) actorLoad.current?.abort();
    };
    window.addEventListener('pagehide', onPageHide);
    authApi
      .mode()
      .then(async ({ mode: selectedMode }) => {
        if (!active) return;
        configureSessionMode(selectedMode === 'SESSION');
        setMode(selectedMode);
        if (selectedMode === 'SESSION') {
          try {
            await loadSession();
          } catch (cause) {
            if (!(cause instanceof ApiError && cause.status === 401)) throw cause;
          }
          return;
        }
        const users = await projectsApi.localActors();
        if (!active) return;
        setActors(users);
        const id = getActorId();
        if (id && users.some((user) => user.id === id)) await loadAccount(id);
        else setActorId(null);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '账号列表加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      active = false;
      actorLoad.current?.abort();
    };
  }, [loadAccount, loadSession]);

  useEffect(() => {
    const expired = () => {
      clearAccount('登录已失效，请重新登录。');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  }, [clearAccount]);

  const handleLogin = useCallback(
    async (login: string, password: string) => {
      await authApi.login(login, password);
      resetLoginOrder();
      const returnTo = (location.state as { returnTo?: string } | null)?.returnTo ?? undefined;
      await loadSession(async (user) => {
        const saved = takeLogoutDestination();
        if (returnTo && returnTo !== '/') {
          setLoginTarget(returnTo);
        } else if (saved && !returnTo) {
          setLoginTarget(
            saved.userId === user.id ? await resumeDestination(user, saved.path) : home,
          );
        } else {
          setLoginTarget(home);
        }
      });
      setMessage('');
    },
    [loadSession, location.state],
  );

  const handleLogout = useCallback(async () => {
    if (!me || loggingOut) return;
    setLoggingOut(true);
    setLogoutError('');
    try {
      await authApi.logout();
      rememberLogout(me.id, location.pathname + location.search + location.hash);
      setConfirmLogout(false);
      setLoginTarget(null);
      clearAccount('已退出登录。');
      // 同步提交退出路由，避免匿名守卫将上一账号的页面记作新深链。
      navigate('/login', { replace: true, state: null, flushSync: true });
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : '退出失败，请重试');
    } finally {
      setLoggingOut(false);
    }
  }, [clearAccount, location.hash, location.pathname, location.search, loggingOut, me, navigate]);

  const handleReferenceChanged = useCallback(async () => {
    if (!me) return;
    setReference(await loadAccountReference(me));
    if (mode === 'SESSION') {
      const updated = await authApi.me();
      setMe(updated);
      setProfile(updated);
    }
  }, [me, mode]);

  const handleProfileUpdated = useCallback((user: AccountProfile) => {
    setMe((current) => (current ? { ...current, ...user } : current));
    setProfile(user);
  }, []);

  return {
    actors,
    me,
    profile,
    reference,
    loading,
    error,
    mode,
    message,
    loggingOut,
    confirmLogout,
    setConfirmLogout,
    loginTarget,
    logoutError,
    setLogoutError,
    clearAccount,
    loadAccount,
    handleLogin,
    handleLogout,
    handleReferenceChanged,
    handleProfileUpdated,
  };
}
