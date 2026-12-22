import type { ThemeConfig } from 'antd';

// 只在浅色业务页加载，驾驶舱沿用原主题。
export const ledgerTheme: ThemeConfig = {
  token: { borderRadius: 6, borderRadiusSM: 4, controlHeight: 32, controlHeightSM: 26 },
  components: {
    Table: {
      headerBg: '#f6f7f9',
      cellPaddingBlockSM: 7,
      cellPaddingInlineSM: 10,
      cellFontSizeSM: 13,
    },
    Button: { primaryShadow: 'none', defaultShadow: 'none' },
  },
};
