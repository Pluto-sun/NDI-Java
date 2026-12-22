import { Empty, Table } from 'antd';
import { TableActionCell } from '../../shared/ui/TableActionCell';
type Archive = {
  id: string;
  originalName: string;
  byteSize: number;
  ownerName: string;
  uploadedAt: string;
  canDelete: boolean;
};
const size = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const time = (value: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(value));

export function ArchiveTable({
  files,
  busy,
  download,
  remove,
}: {
  files: Archive[];
  busy: boolean;
  download: (file: Archive) => void;
  remove: (file: Archive) => void;
}) {
  return (
    <Table<Archive>
      aria-label="已上传待解密压缩包"
      size="small"
      rowKey="id"
      pagination={false}
      dataSource={files}
      scroll={{ x: 800 }}
      locale={{ emptyText: <Empty description="暂无已上传压缩包" /> }}
      columns={[
        {
          title: '文件名',
          dataIndex: 'originalName',
          render: (name: string) => (
            <span style={{ overflowWrap: 'anywhere' }} title={name}>
              {name}
            </span>
          ),
        },
        { title: '大小', width: 100, dataIndex: 'byteSize', render: size },
        { title: '上传人', width: 120, dataIndex: 'ownerName', render: (v) => v || '—' },
        { title: '上传时间（北京时间）', width: 185, dataIndex: 'uploadedAt', render: time },
        {
          title: '操作',
          width: files.some((file) => file.canDelete) ? 116 : 72,
          fixed: 'end',
          render: (_, file) => (
            <TableActionCell
              items={[
                { key: 'download', label: '下载', disabled: busy, onClick: () => download(file) },
                {
                  key: 'remove',
                  label: '删除',
                  danger: true,
                  hidden: !file.canDelete,
                  disabled: busy,
                  onClick: () => remove(file),
                },
              ]}
            />
          ),
        },
      ]}
    />
  );
}
