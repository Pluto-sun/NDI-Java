import { CommentOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Flex,
  Form,
  Image,
  Input,
  Radio,
  Space,
  Tabs,
  Tooltip,
  Upload,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DetailDrawerShell, OverlayActions, useDirtyFormGuard } from '../../shared/ui/OverlayShell';
import { usePermissions } from '../../shared/auth/PermissionContext';
import * as api from './api';
import { categories, errorText, imageTypes, validateImage } from './rules';
import type { Category, Screenshot } from './types';
import { Mine } from './Mine';

export function FeedbackBox() {
  const location = useLocation();
  const [path, setPath] = useState<string>();
  return (
    <>
      <Tooltip title="意见箱">
        <Button
          type="text"
          aria-label="意见箱"
          data-testid="feedback-box-open"
          icon={<CommentOutlined style={{ fontSize: 16 }} />}
          onClick={() => setPath(location.pathname + location.search)}
        >
          意见箱
        </Button>
      </Tooltip>
      {path && <BoxDrawer path={path} close={() => setPath(undefined)} />}
    </>
  );
}

function BoxDrawer({ path, close }: { path: string; close: () => void }) {
  const { isAdmin } = usePermissions();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [tab, setTab] = useState('submit');
  const [category, setCategory] = useState<Category>('BUG');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const draft = useRef<string>(undefined);
  const [images, setImages] = useState<(Screenshot & { src: string })[]>([]);
  const urls = useRef(new Set<string>());
  useEffect(
    () => () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  const dirty = !!content || images.length > 0 || category !== 'BUG';
  function reset() {
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current.clear();
    draft.current = undefined;
    setImages([]);
    setContent('');
    setCategory('BUG');
    setError('');
  }
  const showMine = useDirtyFormGuard(
    dirty,
    busy,
    () => {
      reset();
      setTab('mine');
    },
    false,
  );
  const manage = useDirtyFormGuard(
    dirty,
    busy,
    () => {
      close();
      navigate('/admin/feedback');
    },
    false,
  );
  async function run(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function add(files: File[]) {
    void run(async () => {
      for (const [index, file] of files.entries()) {
        const reason = validateImage(file, images.length + index);
        if (reason) throw new Error(reason);
      }
      for (const file of files) {
        draft.current ??= (await api.reserve()).id;
        const image = await api.upload(draft.current, file);
        const src = URL.createObjectURL(file);
        urls.current.add(src);
        setImages((prev) => [...prev, { ...image, src }]);
      }
    });
  }
  function submit() {
    void run(async () => {
      const length = [...content.trim()].length;
      if (length < 5 || length > 2000) throw new Error('意见描述去除首尾空白后需为 5～2000 字');
      await api.submit(category, content, path, draft.current);
      reset();
      message.success('意见已提交');
      setTab('mine');
    });
  }
  return (
    <DetailDrawerShell
      open
      testIdPrefix="feedback-box"
      title="意见箱"
      size={680}
      onClose={close}
      extra={
        isAdmin ? (
          <Button type="link" data-testid="feedback-manage-open" disabled={busy} onClick={manage}>
            前往管理页 →
          </Button>
        ) : null
      }
    >
      <Tabs
        activeKey={tab}
        onChange={(key) => (key === 'mine' ? showMine() : setTab(key))}
        items={[
          {
            key: 'submit',
            label: <span data-testid="feedback-submit-tab">提交意见</span>,
            disabled: busy,
          },
          {
            key: 'mine',
            label: <span data-testid="feedback-mine-tab">我的意见</span>,
            disabled: busy,
          },
        ]}
      />
      {tab === 'mine' ? (
        <Mine />
      ) : (
        <Form layout="vertical" disabled={busy} onFinish={submit}>
          {error && <Alert title={error} type="error" showIcon />}
          <Form.Item label="意见类型">
            <Radio.Group
              data-testid="feedback-category-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={Object.entries(categories).map(([value, label]) => ({ value, label }))}
            />
          </Form.Item>
          <Form.Item required label="意见描述">
            <Input.TextArea
              data-testid="feedback-content-input"
              rows={6}
              value={content}
              placeholder="请描述遇到的问题或改进建议（5～2000 字）"
              onChange={(e) => setContent(e.target.value)}
              count={{ show: true, max: 2000, strategy: (text) => [...text].length }}
            />
          </Form.Item>
          <Form.Item label="截图">
            <div data-testid="feedback-images-upload">
              <Upload.Dragger
                pastable={!busy && images.length < 5}
                multiple
                disabled={busy || images.length >= 5}
                accept={imageTypes.join(',')}
                showUploadList={false}
                beforeUpload={(file, batch) => {
                  if (file === batch[0]) add(batch);
                  return Upload.LIST_IGNORE;
                }}
              >
                点击、拖拽或粘贴图片（PNG / JPG / JPEG / WebP，最多 5 张，每张 ≤ 5 MB）
              </Upload.Dragger>
            </div>
            <Image.PreviewGroup>
              <Flex gap={8} wrap>
                {images.map((image) => (
                  <Space key={image.id} orientation="vertical">
                    <Image
                      src={image.src}
                      width={92}
                      height={74}
                      style={{ objectFit: 'cover' }}
                      alt={image.originalName}
                    />
                    <Button
                      data-testid="feedback-image-remove"
                      type="link"
                      danger
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          if (!draft.current) return;
                          await api.remove(draft.current, image.id);
                          URL.revokeObjectURL(image.src);
                          urls.current.delete(image.src);
                          setImages((prev) => prev.filter((item) => item.id !== image.id));
                        })
                      }
                    >
                      移除
                    </Button>
                  </Space>
                ))}
              </Flex>
            </Image.PreviewGroup>
          </Form.Item>
          <OverlayActions dirty={dirty} busy={busy}>
            <Button
              data-testid="feedback-submit-btn"
              loading={busy}
              disabled={busy}
              onClick={submit}
            >
              提交意见
            </Button>
          </OverlayActions>
        </Form>
      )}
    </DetailDrawerShell>
  );
}
