import { useMemo, useState } from 'react';
import { MAINLAND_PROVINCES } from './provinces';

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

export interface UseCockpitProvinceScopeParams {
  /** 后端返回的当前账号数据范围；未加载或未提供时默认按 national 展示占位选项 */
  scope?: 'NATIONAL' | 'PROVINCE' | 'CITY';
  /** 后端返回的授权可选省分名称列表（多省接口人/全国账号） */
  authorizedProvinces?: readonly string[];
  /** 单省/地市账号锁定的本省名称 */
  lockedProvinceName?: string;
  /** 是否在加载中禁用切换 */
  disabled?: boolean;
}

/**
 * 站内 4 个独立暗黑驾驶舱共用的「省分视角」交互状态。
 * TODO(DEV): 对接后端各驾驶舱接口返回的 authorizedProvinces 与当前账号省分归属，
 * 并将 selectedProvince 作为可选 province 查询参数透传至后端接口（刷新/30 分钟自动刷新保持当前省分不变）。
 */
export function useCockpitProvinceScope({
  scope,
  authorizedProvinces,
  lockedProvinceName,
  disabled = false,
}: UseCockpitProvinceScopeParams = {}) {
  const [selectedProvince, setSelectedProvince] = useState('');

  const provinceScope = useMemo<CockpitProvinceScopeProps>(() => {
    const isSingleLocked =
      scope === 'CITY' ||
      (scope === 'PROVINCE' && (!authorizedProvinces || authorizedProvinces.length <= 1));

    if (isSingleLocked) {
      return {
        value: lockedProvinceName ?? '',
        options: [],
        mode: 'locked',
        lockedLabel: lockedProvinceName || '本省视角',
        onChange: () => {},
        disabled: true,
      };
    }

    const sourceList =
      authorizedProvinces && authorizedProvinces.length > 0
        ? authorizedProvinces
        : MAINLAND_PROVINCES;

    const mode: CockpitProvinceScopeMode =
      scope === 'PROVINCE' && authorizedProvinces && authorizedProvinces.length > 1
        ? 'multi'
        : 'national';

    return {
      value: selectedProvince,
      options: sourceList.map((name) => ({ value: name, label: name })),
      mode,
      onChange: setSelectedProvince,
      disabled,
    };
  }, [scope, authorizedProvinces, lockedProvinceName, selectedProvince, disabled]);

  return {
    selectedProvince,
    setSelectedProvince,
    provinceScope,
  };
}
