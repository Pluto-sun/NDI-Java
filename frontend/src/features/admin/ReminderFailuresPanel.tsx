import { Button, Table } from 'antd';
import { useEffect, useState } from 'react';
import { requestAt } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';
type Failure = { caseId: string; projectName: string; audience: string; reason: string };
const root = '/api/v1/projects/admin/inactivity-reminders';
export function ReminderFailuresPanel() {
  const [rows, setRows] = useState<Failure[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => requestAt<Failure[]>(root, '/failures').then(setRows);
  useEffect(() => {
    void load().catch((cause) => setError(cause.message));
  }, []);
  return (
    <section className="panel reminder-failures">
      <div className="inline-actions">
        <h2>督办失败与重试</h2>
        <Button
          htmlType="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await load();
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : '加载失败，请刷新页面重试');
            } finally {
              setBusy(false);
            }
          }}
        >
          刷新失败记录
        </Button>
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <div className="admin-inner-scroll">
        <Table
          aria-label="督办重试"
          size="small"
          style={{ minHeight: 320, fontVariantNumeric: 'tabular-nums' }}
          pagination={false}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: '暂无数据' }}
          rowKey={(row) => row.caseId + row.audience}
          dataSource={rows}
          columns={[
            { title: '项目', key: '项目', render: (_, row) => <>{row.projectName}</> },
            {
              title: '层级',
              key: '层级',
              render: (_, row) => (
                <>
                  {{ PROVINCE: '省分', INTERFACE: '接口人', GROUP: '集团' }[row.audience] ??
                    row.audience}
                </>
              ),
            },
            { title: '原因', key: '原因', render: (_, row) => <>{row.reason}</> },
            {
              title: '操作',
              key: '操作',
              fixed: 'right',
              render: (_, row) => (
                <>
                  {row.audience === 'GROUP' && (
                    <Button
                      htmlType="button"
                      disabled={busy}
                      onClick={async () => {
                        if (busy) return;
                        setBusy(true);
                        setError('');
                        try {
                          const result = await requestAt<{ status: string }>(
                            root,
                            '/' + row.caseId + '/retry-group',
                            { method: 'POST' },
                          );
                          setNotice(
                            result.status === 'DELIVERED'
                              ? '集团督办重试成功'
                              : '重试已完成，请查看最新失败记录',
                          );
                          await load();
                        } catch (cause) {
                          setError(cause instanceof Error ? cause.message : '重试失败');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      重试集团督办
                    </Button>
                  )}
                </>
              ),
            },
          ]}
        />
      </div>
    </section>
  );
}
