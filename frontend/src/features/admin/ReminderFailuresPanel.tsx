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
        <button
          type="button"
          className="secondary-button compact-button"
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
        </button>
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <div className="admin-inner-scroll">
        <table aria-label="督办重试">
          <thead>
            <tr>
              <th>项目</th>
              <th>层级</th>
              <th>原因</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.caseId + row.audience}>
                <td>{row.projectName}</td>
                <td>
                  {{ PROVINCE: '省分', INTERFACE: '接口人', GROUP: '集团' }[row.audience] ??
                    row.audience}
                </td>
                <td>{row.reason}</td>
                <td>
                  {row.audience === 'GROUP' && (
                    <button
                      type="button"
                      className="secondary-button compact-button"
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
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
