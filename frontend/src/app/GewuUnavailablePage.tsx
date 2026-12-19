import { Button, Result } from 'antd';
import { Link } from 'react-router-dom';

export function GewuUnavailablePage() {
  return (
    <Result
      status="warning"
      title={<h2>格物能力指标驾驶舱暂不可用</h2>}
      subTitle="请联系管理员确认驾驶舱接入状态，或稍后重试。"
      extra={[
        <Button key="retry" onClick={() => window.location.reload()}>
          重试
        </Button>,
        <Link key="back" to="/workbench">
          返回项目管理驾驶舱
        </Link>,
      ]}
    />
  );
}
