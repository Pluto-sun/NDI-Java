import { DownloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useState } from 'react';
import { requestBlobAt } from '../api/http';
import { downloadWorkbook } from '../imports/importWizard';
import { Feedback } from './Feedback';

/** 使用已应用的 URL 条件导出全部页，不提交尚未查询的筛选草稿。 */
export function CsvExportButton({
  root,
  query,
  filename,
}: {
  root: string;
  query: string;
  filename: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <Button
        size="small"
        icon={<DownloadOutlined />}
        loading={busy}
        disabled={busy}
        title="导出当前已应用筛选条件内的全部记录"
        className="ndi-antd-scope"
        onClick={async () => {
          setBusy(true);
          setError('');
          const params = new URLSearchParams(query);
          params.delete('page');
          params.delete('size');
          try {
            downloadWorkbook(
              await requestBlobAt(root, '/export.csv?' + params.toString()),
              filename + '.csv',
            );
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : '导出失败，请重试');
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? '导出中…' : '导出 CSV'}
      </Button>
      {error && <Feedback tone="error">{error}</Feedback>}
    </>
  );
}
