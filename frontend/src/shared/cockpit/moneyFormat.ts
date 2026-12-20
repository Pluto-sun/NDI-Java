import { formatCockpitMoney } from '../ui/format';

export interface SmartMoney {
  value: string;
  unit: '万元' | '亿元';
  text: string;
  wanText: string;
}

/**
 * 驾驶舱金额智能单位格式化（输入单位为万元）：
 * - 未满 1 亿元（|金额| < 10000 万元）统一显示 `XXX.XX 万元`
 * - 达到或超过 1 亿元（|金额| >= 10000 万元）自动换算显示 `XX.XX 亿元`
 */
export function formatSmartMoney(valueWan: string | number | null | undefined): SmartMoney {
  const raw =
    valueWan === null || valueWan === undefined || String(valueWan).trim() === ''
      ? '0'
      : String(valueWan).trim();
  const numeric = Number(raw);
  const safeRaw = Number.isFinite(numeric) ? raw : '0';
  const useYi = Number.isFinite(numeric) && Math.abs(numeric) >= 10000;
  const value = useYi ? formatCockpitMoney(safeRaw, 4, 2) : formatCockpitMoney(safeRaw, 0, 2);
  const unit: '万元' | '亿元' = useYi ? '亿元' : '万元';
  const wanText = `${formatCockpitMoney(safeRaw, 0, 2)} 万元`;
  return {
    value,
    unit,
    text: `${value} ${unit}`,
    wanText,
  };
}
