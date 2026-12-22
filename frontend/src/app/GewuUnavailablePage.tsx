import { Button, Result } from 'antd';
import { returnToWorkbench } from '../shared/cockpit/navigation';
import { useNavigate } from 'react-router-dom';

export function GewuUnavailablePage() {
  const navigate = useNavigate();
  return (
    <Result
      status="warning"
      title={<h2>格物能力指标驾驶舱暂不可用</h2>}
      subTitle="请联系管理员确认驾驶舱接入状态，或稍后重试。"
      extra={[
        <Button key="retry" onClick={() => window.location.reload()}>
          重试
        </Button>,
        <Button key="back" onClick={() => returnToWorkbench(navigate)}>
          返回工作台
        </Button>,
      ]}
    />
  );
}
