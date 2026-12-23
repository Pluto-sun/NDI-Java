import { Alert, App, Button, Select, Space, Table, Tag } from 'antd';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppModal } from '../../shared/ui/AppModal';
import { ImportStepsShell } from '../../shared/ui/ImportStepsShell';

interface ImportPreviewRow {
  rowNo: number;
  unifiedName: string;
  refNo: string;
  contractAmount: string;
  status: 'PASS' | 'CONFLICT' | 'ERROR';
  statusText: string;
  strategy: 'OVERWRITE' | 'SKIP' | 'CREATE' | 'FIX';
}

const INITIAL_ROWS: ImportPreviewRow[] = [
  {
    rowNo: 2,
    unifiedName: '东莞精密模具5G工厂',
    refNo: 'CT-2026-0211',
    contractAmount: '540.00',
    status: 'PASS',
    statusText: '校验通过',
    strategy: 'CREATE',
  },
  {
    rowNo: 3,
    unifiedName: '佛山智慧家电5G全连接工厂一期',
    refNo: 'CT-2026-0081',
    contractAmount: '1,360.00',
    status: 'CONFLICT',
    statusText: '命中已有编号',
    strategy: 'OVERWRITE',
  },
  {
    rowNo: 4,
    unifiedName: '深圳电子制造专网扩容',
    refNo: 'BIZ-GD-2026091',
    contractAmount: '420.00',
    status: 'PASS',
    statusText: '校验通过',
    strategy: 'CREATE',
  },
  {
    rowNo: 5,
    unifiedName: '汕头化纤厂5G专网项目',
    refNo: '—',
    contractAmount: '310.00',
    status: 'ERROR',
    statusText: '网络化缺业务编号',
    strategy: 'FIX',
  },
];

export function FormalProjectImportPage({ isBypass }: { isBypass: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const [rows, setRows] = useState<ImportPreviewRow[]>(INITIAL_ROWS);
  const [completed, setCompleted] = useState(false);

  const handleClose = () => navigate({ pathname: '/projects', search: location.search });

  const handleSubmit = () => {
    // TODO(DEV): 对接正式项目批量导入提交接口（非免审暂存待审批次表并生成 1 张第 6 组批次单，落库瞬间重检唯一性）
    setCompleted(true);
    message.success(
      isBypass
        ? '正式项目批量导入已免审直通落库并记审计'
        : '已暂存待审批次表并合并提交 1 张第 6 组批量导入审批单',
    );
  };

  return (
    <AppModal
      open
      width={880}
      title="正式项目批量导入"
      onCancel={handleClose}
      footer={
        <Space>
          <Button onClick={handleClose}>{completed ? '完成' : '取消'}</Button>
          {!completed && (
            <Button type="primary" onClick={handleSubmit}>
              {isBypass ? '确认导入（免审直通落库）' : '暂存批次表并提交 1 张第 6 组审批单'}
            </Button>
          )}
        </Space>
      }
    >
      <ImportStepsShell step={2} completed={completed}>
        <Space orientation="vertical" size={12} style={{ width: '100%', marginTop: 14 }}>
          <Alert
            type="warning"
            showIcon
            title="导入模板不含「是否标杆项目」与「行业版产品」字段，直接导入不反向建商机；命中同编号行仅允许选「覆盖（不累加）」或「跳过」。"
          />
          <Table<ImportPreviewRow>
            rowKey="rowNo"
            size="small"
            pagination={false}
            dataSource={rows}
            columns={[
              { title: '行号', dataIndex: 'rowNo', width: 64, render: (v: number) => `第${v}行` },
              { title: '统一项目名称', dataIndex: 'unifiedName', ellipsis: true },
              { title: '合同/业务编号', dataIndex: 'refNo', width: 145 },
              {
                title: '合同总额(万)',
                dataIndex: 'contractAmount',
                width: 110,
                align: 'right',
              },
              {
                title: '校验结果',
                dataIndex: 'statusText',
                width: 145,
                render: (text: string, record: ImportPreviewRow) => (
                  <Tag
                    color={
                      record.status === 'PASS'
                        ? 'green'
                        : record.status === 'CONFLICT'
                          ? 'gold'
                          : 'red'
                    }
                  >
                    {text}
                  </Tag>
                ),
              },
              {
                title: '处理策略',
                width: 165,
                render: (_: unknown, record: ImportPreviewRow) =>
                  record.status === 'CONFLICT' ? (
                    <Select
                      size="small"
                      style={{ width: 148 }}
                      value={record.strategy}
                      onChange={(val) =>
                        setRows((prev) =>
                          prev.map((r) => (r.rowNo === record.rowNo ? { ...r, strategy: val } : r)),
                        )
                      }
                      options={[
                        { value: 'OVERWRITE', label: '覆盖已有（不累加）' },
                        { value: 'SKIP', label: '跳过' },
                      ]}
                    />
                  ) : record.status === 'PASS' ? (
                    '新增正式项目'
                  ) : (
                    '需修正后重传'
                  ),
              },
            ]}
          />
        </Space>
      </ImportStepsShell>
    </AppModal>
  );
}
