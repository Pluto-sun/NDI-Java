import { createContext, useEffect, useState } from 'react';
import { resolveProvince } from './provincePolicy';
import { useCockpitRefresh } from '../api/useCockpitRefresh';

export const SelectedProvince = createContext('');

export interface CockpitProvinceOption {
  value: string;
  label: string;
}

export type CockpitProvinceScopeMode = 'national' | 'multi' | 'locked' | 'hidden';

export interface CockpitProvinceScopeProps {
  /** 当前选中的省分视角；空字符串 '' 表示「全国（全部）」 */
  value: string;
  /** 授权可选省分列表（不含「全国（全部）」） */
  options: CockpitProvinceOption[];
  /** 多省/全国账号可切换；单省/地市账号锁定本省或隐藏 */
  mode: CockpitProvinceScopeMode;
  /** 当 mode === 'locked' 时展示的本省名称 */
  lockedLabel?: string;
  /** 切换省分视角回调 */
  onChange: (province: string) => void;
  /** 数据加载中禁用交互 */
  disabled?: boolean;
}

type Loader<T> = (signal: AbortSignal, province: string) => Promise<T>;

// App 按账号和舱重挂载，load 的引用覆盖原筛选条件。只保留本实例同一请求的结果。
export function useCockpitProvinceScope<T extends { authorizedProvinces: string[] }>(
  load: Loader<T>,
) {
  const [selectedProvince, select] = useState('');
  const [names, setNames] = useState<string[]>([]);
  const [attempt, retry] = useState(0);
  const [view, setView] = useState<{
    load: Loader<T>;
    province: string;
    attempt: number;
    data?: T;
    error?: string;
    updatedAt?: string;
  }>();
  const current = view?.load === load && view.province === selectedProvince ? view : undefined;
  const busy = current?.attempt !== attempt;
  const refresh = () => {
    if (!busy) retry((n) => n + 1);
  };
  useCockpitRefresh(refresh);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const key = { load, province: selectedProvince, attempt };
    async function run() {
      try {
        const data = await load(signal, selectedProvince);
        if (signal.aborted) return;
        const required = resolveProvince(data.authorizedProvinces, selectedProvince);
        setNames(data.authorizedProvinces);
        if (required !== selectedProvince) {
          setView(undefined);
          select(required);
          return;
        }
        setView({ ...key, data, updatedAt: new Date().toISOString() });
      } catch (cause) {
        if (signal.aborted) return;
        setNames([]);
        setView({ ...key, error: cause instanceof Error ? cause.message : '驾驶舱加载失败' });
      }
    }
    void run();
    return () => controller.abort();
  }, [load, selectedProvince, attempt]);
  const provinceScope: CockpitProvinceScopeProps = {
    value: selectedProvince,
    options: names.map((value) => ({ value, label: value })),
    mode: names.length === 0 ? 'hidden' : names.length === 1 ? 'locked' : 'multi',
    lockedLabel: names[0],
    onChange(value) {
      if (names.length > 1 && (!value || names.includes(value)) && value !== selectedProvince) {
        setView(undefined);
        select(value);
      }
    },
  };
  return {
    provinceScope,
    selectedProvince,
    busy,
    refresh,
    data: current?.data,
    error: current?.error,
    updatedAt: current?.updatedAt,
  };
}
