import type { ThemeConfig } from 'antd';

export const NDI_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const ndiTheme: ThemeConfig = {
  token: {
    colorPrimary: '#D61F26',
    colorLink: '#D61F26',
    colorBgLayout: '#F5F6F8',
    colorBgContainer: '#FFFFFF',
    colorBorderSecondary: '#EAECEF',
    borderRadius: 6,
    fontSize: 13,
    fontFamily: NDI_FONT_STACK,
  },
  components: {
    Form: {
      labelFontSize: 13,
      labelColor: '#262626',
      verticalLabelPadding: '0 0 4px',
      itemMarginBottom: 12,
    },
    Layout: {
      bodyBg: '#F5F6F8',
      headerBg: '#FFFFFF',
      siderBg: '#FFFFFF',
      headerHeight: 64,
      headerPadding: '0 24px',
    },
    Menu: {
      itemBg: '#FFFFFF',
      subMenuItemBg: '#FFFFFF',
      itemSelectedBg: '#FFF1F0',
      itemSelectedColor: '#D61F26',
      itemHoverBg: '#FFF5F5',
      itemHoverColor: '#D61F26',
      activeBarWidth: 3,
      activeBarBorderWidth: 0,
    },
  },
};
