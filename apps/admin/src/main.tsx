import { App as AntApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { createRoot } from 'react-dom/client';
import App from './App';
import 'antd/dist/reset.css';
import './style.css';

createRoot(document.getElementById('app')!).render(
  <ConfigProvider locale={zhCN} theme={{
    token: {
      colorPrimary: '#28644F',
      colorText: '#192D2A',
      colorTextSecondary: '#576965',
      colorBorderSecondary: '#E7EDEB',
      colorBgLayout: '#F2F5F5',
      borderRadius: 7,
      controlHeight: 36,
      fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif',
    },
    components: {
      Table: { headerBg: '#F7F9F8', headerColor: '#586B66', cellPaddingBlock: 14, rowHoverBg: '#F5F9F7' },
      Button: { primaryShadow: 'none', defaultShadow: 'none' },
    },
  }}>
    <AntApp><App /></AntApp>
  </ConfigProvider>,
);
