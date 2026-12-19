import { Alert, Button, Card, Empty, Space, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { ListPagination } from '../../shared/ui/ListPagination';
import { InactivityNoticeCard } from './components/InactivityNoticeCard';
import { inactivityApi, type InactivityCase } from './inactivityApi';

export function ProjectInactivityNotices() {
  const [items, setItems] = useState<InactivityCase[]>([]);
  const [history, setHistory] = useState(false);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    inactivityApi
      .mine(history, page)
      .then((result) => {
        if (active) {
          setItems(result.items);
          setPages(result.totalPages);
          setTotal(result.totalElements);
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '督办加载失败');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [history, page, revision]);

  return (
    <Card
      size="small"
      variant="outlined"
      className="ndi-antd-scope"
      aria-labelledby="inactivity-heading"
      title={
        <Space orientation="horizontal" size={6}>
          <span
            id="inactivity-heading"
            aria-label="项目超时督办"
            style={{ fontSize: 15, fontWeight: 600 }}
          >
            项目超时督办
          </span>
          <InfoTooltip
            content="连续 30 天未变动发起督办，33 天和 36 天逐级升级。更新项目进展或正式信息后自动闭环。标记已读只清除个人未读提醒，不关闭督办，也不代替转发或更新项目。"
            label="项目超时督办说明"
            align="left"
          />
        </Space>
      }
      extra={
        <Space orientation="horizontal" size={6} aria-label="督办列表筛选">
          <Button
            size="small"
            type={!history ? 'primary' : 'default'}
            aria-pressed={!history}
            onClick={() => {
              setHistory(false);
              setPage(0);
              setNotice('');
            }}
          >
            待处理
          </Button>
          <Button
            size="small"
            type={history ? 'primary' : 'default'}
            aria-pressed={history}
            onClick={() => {
              setHistory(true);
              setPage(0);
              setNotice('');
            }}
          >
            处理历史
          </Button>
        </Space>
      }
      style={{ borderColor: '#EAECEF' }}
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        {notice && <Alert type="success" showIcon title={notice} />}
        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button size="small" onClick={() => setRevision((value) => value + 1)}>
                重新加载督办
              </Button>
            }
          />
        )}
        {busy ? (
          <div style={{ padding: '20px 0', textAlign: 'center' }}>
            <Spin />
          </div>
        ) : (
          !error && (
            <>
              {items.length > 0 ? (
                items.map((item) => (
                  <InactivityNoticeCard
                    key={item.id}
                    item={item}
                    onRead={() => {
                      refreshNotificationCounts();
                      setNotice('已标记为已读，督办仍需处理。');
                      setRevision((value) => value + 1);
                    }}
                    onForwarded={() => {
                      refreshNotificationCounts();
                      setNotice('督办已转发，处理记录已保留。');
                      setPage(0);
                      setRevision((value) => value + 1);
                    }}
                  />
                ))
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={history ? '暂无督办处理历史' : '暂无待处理督办'}
                />
              )}
              {pages > 1 && (
                <ListPagination
                  label="督办通知"
                  page={page}
                  totalPages={pages}
                  totalElements={total}
                  onPageChange={setPage}
                />
              )}
            </>
          )
        )}
      </Space>
    </Card>
  );
}
