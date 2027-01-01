import { useCallback, useEffect, useState } from 'react';
import { CockpitSelect, useCockpitProvinceScope } from './CockpitShell';

export interface AnnualScope {
  year: number;
  currentMonth: number;
  availableYears: number[];
  authorizedProvinces: string[];
}

export function useAnnualScope<T extends AnnualScope>(
  kind: 'revenue' | 'wangwu',
  load: (signal: AbortSignal, province: string, year: number) => Promise<T>,
) {
  const [year, setYear] = useState(() =>
    Number(
      new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Shanghai' }).format(
        new Date(),
      ),
    ),
  );
  const [years, setYears] = useState<number[]>([year]);
  const read = useCallback(
    async (signal: AbortSignal, province: string) => {
      const data = await load(signal, province, year);
      if (data.year !== year) throw new Error('返回的统计年度与所选年度不符，请重试');
      return data;
    },
    [load, year],
  );
  const scope = useCockpitProvinceScope(read);
  const data = scope.data;
  // 请求中仍可连续选年，只有已被省分及请求时序校验接纳的响应才更新选项。
  useEffect(() => {
    if (data) setYears(data.availableYears);
  }, [data]);
  const yearSelect = (
    <CockpitSelect<number>
      aria-label="统计年度"
      data-testid={kind + '-cockpit-year-select'}
      style={{ width: 96 }}
      value={year}
      onChange={setYear}
      options={[...new Set([...years, year])]
        .sort((a, b) => b - a)
        .map((value) => ({ value, label: value + '年' }))}
    />
  );
  return { ...scope, yearSelect };
}

export function annualQuery(year: number, province: string) {
  const params = new URLSearchParams({ year: String(year) });
  if (province) params.set('province', province);
  return '?' + params;
}
