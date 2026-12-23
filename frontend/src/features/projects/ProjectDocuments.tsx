import { DeleteOutlined, DownloadOutlined, InboxOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Popconfirm,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd';
import type { TableColumnsType, UploadFile } from 'antd';
import { useEffect, useState } from 'react';
import { uploadFileWithPresignedIntent } from '../../shared/api/uploadToPresignedUrl';
import { dateTime } from '../../shared/ui/format';
import { downloadAttachment } from '../../shared/util/downloadAttachment';
import { projectsApi } from '../../shared/projects/api';
import type { DocumentPurpose, ProjectDocument } from '../../shared/projects/types';

const PURPOSES: Record<DocumentPurpose, string> = {
  GENERAL: '普通资料',
  CUSTOMER_SOLUTION: '客户侧交流方案',
  AWARD_NOTICE: '中标通知书',
};

const MEDIA_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

export function ProjectDocuments({
  projectId,
  readOnly,
  onChanged,
}: {
  projectId: string;
  readOnly: boolean;
  onChanged?: () => void;
}) {
  const { message: antdMessage } = App.useApp();
  const [items, setItems] = useState<ProjectDocument[]>([]);
  const [purpose, setPurpose] = useState<DocumentPurpose>('GENERAL');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    projectsApi
      .documents(projectId)
      .then((result) => {
        if (active) setItems(result);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '资料加载失败');
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  async function handleUpload() {
    if (!pendingFile) return;
    setError('');
    setNotice('');
    const extension = pendingFile.name.split('.').at(-1)?.toLowerCase() ?? '';
    const mediaType = MEDIA_TYPES[extension];
    if (!mediaType || pendingFile.size < 1 || pendingFile.size > 20 * 1024 * 1024) {
      setError('仅支持 20 MB 以内的非空 PDF、DOCX、PPTX、PNG 或 JPG 文件。');
      return;
    }
    setBusy(true);
    setUploadPercent(25);
    try {
      await uploadFileWithPresignedIntent({
        file: pendingFile,
        beginUpload: async (sha256Hex) => {
          setUploadPercent(50);
          return projectsApi.beginUpload(projectId, {
            purpose,
            originalName: pendingFile.name,
            mediaType,
            byteSize: pendingFile.size,
            sha256Hex,
          });
        },
        completeUpload: async (intent) => {
          setUploadPercent(85);
          return projectsApi.completeUpload(projectId, intent.documentId);
        },
      });
      setUploadPercent(100);
      setItems(await projectsApi.documents(projectId));
      setPendingFile(null);
      setFileList([]);
      setNotice('资料上传完成，可用于阶段推进。');
      antdMessage.success('资料上传完成，可用于阶段推进。');
      onChanged?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '上传失败，请重试');
    } finally {
      setBusy(false);
      setUploadPercent(0);
    }
  }

  async function handleDownload(item: ProjectDocument) {
    setError('');
    try {
      const { attachmentUrl } = await projectsApi.downloadUrl(projectId, item.id);
      downloadAttachment(attachmentUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '下载失败');
    }
  }

  async function handleRemove(item: ProjectDocument) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await projectsApi.deleteDocument(projectId, item.id);
      setItems(await projectsApi.documents(projectId));
      setNotice('资料已删除。');
      antdMessage.success('资料已删除。');
      onChanged?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败');
    } finally {
      setBusy(false);
    }
  }

  const columns: TableColumnsType<ProjectDocument> = [
    {
      title: '文件名称',
      dataIndex: 'originalName',
      key: 'originalName',
      render: (name: string) => (
        <Typography.Text strong ellipsis={{ tooltip: true }} style={{ maxWidth: 320 }}>
          {name}
        </Typography.Text>
      ),
    },
    {
      title: '资料用途',
      dataIndex: 'purposeCode',
      key: 'purposeCode',
      width: 140,
      render: (code: DocumentPurpose) => <Tag style={{ marginInlineEnd: 0 }}>{PURPOSES[code]}</Tag>,
    },
    {
      title: '上传时间',
      dataIndex: 'completedAt',
      key: 'completedAt',
      width: 170,
      render: (value: string) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {dateTime(value)}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: readOnly ? 84 : 150,
      render: (_val, item) => (
        <Space orientation="horizontal" size={4}>
          <Button
            type="link"
            size="small"
            icon={<DownloadOutlined aria-hidden="true" />}
            style={{ paddingInline: 4 }}
            onClick={() => void handleDownload(item)}
          >
            下载
          </Button>
          {!readOnly && (
            <Popconfirm
              title={`确定删除资料“${item.originalName}”吗？`}
              description="删除后无法在商机资料中查看。"
              okText="确认删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => void handleRemove(item)}
            >
              <Button
                type="link"
                size="small"
                danger
                disabled={busy}
                icon={<DeleteOutlined aria-hidden="true" />}
                aria-label={`删除资料 ${item.originalName}`}
                style={{ paddingInline: 4 }}
              >
                删除
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Card
      size="small"
      variant="outlined"
      className="ndi-antd-scope"
      data-testid="project-documents-card"
      title={
        <Typography.Title level={5} style={{ margin: 0, fontSize: 14 }}>
          商机资料
        </Typography.Title>
      }
      style={{ borderColor: '#EAECEF' }}
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          {readOnly
            ? '当前账号或项目状态为只读，可查看和下载已有资料。'
            : '资料保存在对象存储中；申请阶段推进前，请先上传对应材料。'}
        </Typography.Text>

        {error && <Alert type="error" showIcon title={error} />}
        {notice && <Alert type="success" showIcon title={notice} />}

        {!readOnly && (
          <Space orientation="vertical" size={10} style={{ width: '100%' }}>
            <Space orientation="horizontal" size={10} wrap>
              <span>资料用途：</span>
              <Select<DocumentPurpose>
                aria-label="资料用途"
                style={{ width: 200 }}
                value={purpose}
                disabled={busy}
                options={Object.entries(PURPOSES).map(([code, label]) => ({
                  value: code as DocumentPurpose,
                  label,
                }))}
                onChange={setPurpose}
              />
              <Button
                type="primary"
                disabled={busy || !pendingFile}
                loading={busy}
                onClick={() => void handleUpload()}
              >
                {busy ? '上传并校验中…' : '上传资料'}
              </Button>
            </Space>

            <Upload.Dragger
              maxCount={1}
              accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg"
              disabled={busy}
              fileList={fileList}
              beforeUpload={(file) => {
                setPendingFile(file);
                setFileList([
                  {
                    uid: file.uid,
                    name: file.name,
                    size: file.size,
                    status: 'done',
                  },
                ]);
                setError('');
                return false;
              }}
              onRemove={() => {
                setPendingFile(null);
                setFileList([]);
              }}
            >
              <p className="ant-upload-drag-icon" style={{ marginBottom: 6 }}>
                <InboxOutlined style={{ color: '#D61F26', fontSize: 28 }} />
              </p>
              <p className="ant-upload-text" style={{ marginBottom: 4 }}>
                点击或拖拽文件到此区域选择资料
              </p>
              <p className="ant-upload-hint" style={{ fontSize: 12 }}>
                仅支持 20 MB 以内的非空 PDF、DOCX、PPTX、PNG 或 JPG 文件
              </p>
            </Upload.Dragger>

            {busy && uploadPercent > 0 && <Progress percent={uploadPercent} size="small" />}
          </Space>
        )}

        <Table<ProjectDocument>
          size="small"
          rowKey="id"
          columns={columns}
          dataSource={items}
          pagination={false}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无商机资料" />,
          }}
        />
      </Space>
    </Card>
  );
}
