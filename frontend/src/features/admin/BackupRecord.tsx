import { Button } from 'antd';
import { dateTime } from '../../shared/ui/format';
import { type BackupTask } from './backupApi';

const statuses: Record<BackupTask['status'], string> = {
  PENDING: '等待处理',
  RUNNING: '正在归档',
  SUCCEEDED: '已完成',
  FAILED: '失败',
};
const errors: Record<string, string> = {
  RESTORED: '该任务来自恢复快照，已中止；需要时请重新创建备份。',
  INTERRUPTED: '工作进程中断，请核查存储后重新发起。',
  ACTOR_REVOKED: '发起人的管理员权限已失效，任务未执行。',
  LIMIT_EXCEEDED: '超过归档容量或运行预算，请调整配置。',
  INTEGRITY_FAILED: '对象大小或摘要不符，请核查资料。',
  STORAGE_FAILED: '数据库或对象存储读取失败，请核查连接和对象完整性。',
  UNSUPPORTED_SCHEMA: '存在不支持的数据库结构，或备份期间发生结构变更。',
  BUSY: '备份引擎繁忙，请稍后重新发起。',
  INTERNAL_ERROR: '任务异常，请联系管理员核查日志。',
};

import { Card, Descriptions } from 'antd';
export function BackupRecord({
  item,
  downloading,
  download,
}: {
  item: BackupTask;
  downloading: string | null;
  download: (item: BackupTask) => Promise<void>;
}) {
  return (
    <li>
      <Card size="small">
        <h2>{item.backupCode}</h2>
        <p>
          状态：<strong>{statuses[item.status]}</strong>
        </p>
        <Descriptions size="small" bordered column={3}>
          <Descriptions.Item label="申请时间">{dateTime(item.requestedAt)}</Descriptions.Item>
          <Descriptions.Item label="快照时间">
            {item.snapshotAt ? dateTime(item.snapshotAt) : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="完成时间">
            {item.finishedAt ? dateTime(item.finishedAt) : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="归档大小">
            {item.archiveBytes === null
              ? '—'
              : `${(item.archiveBytes / 1024 / 1024).toFixed(2)} MiB`}
          </Descriptions.Item>
          <Descriptions.Item label="数据表／正式对象">
            {item.tableCount ?? '—'}／{item.objectCount ?? '—'}
          </Descriptions.Item>
        </Descriptions>
        {item.sha256 && (
          <p className="backup-checksum">
            SHA-256：<code>{item.sha256}</code>
          </p>
        )}
        {item.status === 'FAILED' && (
          <p>失败原因：{errors[item.errorCode ?? ''] ?? '未知异常，请联系管理员核查。'}</p>
        )}
        {item.status === 'SUCCEEDED' && (
          <Button
            htmlType="button"
            disabled={downloading !== null}
            onClick={() => void download(item)}
          >
            {downloading === item.id ? '正在校验下载…' : '下载归档'}
          </Button>
        )}
      </Card>
    </li>
  );
}
