import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import './styles/tokens.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OverlayHistory } from './shared/ui/OverlayHistory';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { App } from './app/App';
import { ndiTheme } from './app/theme';
import './app/shell.css';
import './index.css';

dayjs.locale('zh-cn');
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <OverlayHistory>
        <App />
      </OverlayHistory>
    ),
  },
]);
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider locale={zhCN} theme={ndiTheme} button={{ autoInsertSpace: false }}>
      <AntdApp
        message={{ top: 64, duration: 3, maxCount: 3 }}
        notification={{ placement: 'topRight', top: 64, duration: 4.5, maxCount: 3 }}
      >
        <RouterProvider router={router} />
      </AntdApp>
    </ConfigProvider>
  </React.StrictMode>,
);
