import { useEffect, useState } from 'react';
import { projectsApi } from '../../shared/projects/api';
import type { ProjectUser } from '../../shared/projects/types';

type Directory = { scope: string; accounts: ProjectUser[]; leaders: ProjectUser[] };
export function usePeopleDirectory(
  open: boolean,
  projectId: string,
  scope: string,
  search: string,
) {
  const [defaults, setDefaults] = useState<Directory>();
  const [results, setResults] = useState<Directory>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([scope, search]);
  useEffect(() => {
    if (!open) {
      setDefaults(undefined);
      setResults(undefined);
      setError('');
      return;
    }
    let active = true;
    setError('');
    setResults(undefined);
    const load = async (keyword: string, scope: string) => {
      const [accounts, leaders] = await Promise.all([
        projectsApi.peopleAccounts(projectId, keyword, false),
        projectsApi.peopleAccounts(projectId, keyword, true),
      ]);
      return { accounts, leaders, scope };
    };
    async function run() {
      const base = defaults?.scope === scope ? defaults : await load('', scope);
      if (!active) return;
      setDefaults(base);
      const filtered = search ? await load(search, key) : { ...base, scope: key };
      if (active) setResults(filtered);
    }
    void run().catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : '账号目录加载失败');
    });
    return () => {
      active = false;
    };
  }, [open, projectId, scope, search, retry]);
  const current = results?.scope === key ? results : undefined;
  return {
    leaders: current?.leaders ?? [],
    accounts: current?.accounts ?? [],
    base: defaults?.scope === scope ? defaults.leaders : undefined,
    loading: !current && !error,
    error,
    retry: () => setRetry((v) => v + 1),
  };
}
