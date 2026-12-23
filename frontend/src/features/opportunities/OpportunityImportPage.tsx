import { Alert, Button, Space, Typography } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppModal } from '../../shared/ui/AppModal';
import { ImportStepsShell } from '../../shared/ui/ImportStepsShell';

export function OpportunityImportPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const handleClose = () => navigate({ pathname: '/opportunities', search: location.search });

  return (
    <AppModal
      open
      width={720}
      title="商机批量导入"
      onCancel={handleClose}
      footer={<Button onClick={handleClose}>关闭</Button>}
    >
      <ImportStepsShell step={1} completed={false}>
        <Space orientation="vertical" size={12} style={{ width: '100%', marginTop: 14 }}>
          <Alert
            type="info"
            showIcon
            title="最新商机导入模板已新增「行业版产品」9 项静态枚举列（选填），并移除「是否标杆项目」与「待计收」阶段写入。"
          />
          <div
            style={{
              border: '1px dashed #d9dde3',
              borderRadius: 6,
              padding: 32,
              textAlign: 'center',
            }}
          >
            <Typography.Text type="secondary">
              {/* TODO(DEV): 对接商机批量导入上传与校验接口 */}
              点击或拖拽 Excel 模板文件至此区域（待后端接口联调）
            </Typography.Text>
          </div>
        </Space>
      </ImportStepsShell>
    </AppModal>
  );
}
