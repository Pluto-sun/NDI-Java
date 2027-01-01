import { Alert, Button, Upload } from 'antd';
import { useState } from 'react';
import { photoTypes, prepareImages, type ImageRule } from './imageBatch';

interface ImageInputProps {
  prefix: string;
  label: string;
  hint: string;
  disabled: boolean;
  count: number;
  types?: string[];
  validate: ImageRule;
  onFiles: (files: File[]) => void;
}

export function ImageInput({
  prefix,
  label,
  hint,
  disabled,
  count,
  types = photoTypes,
  validate,
  onFiles,
}: ImageInputProps) {
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  function accept(files: File[]) {
    if (disabled) return;
    try {
      const batch = prepareImages(files, count, validate);
      setError('');
      onFiles(batch);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '图片读取失败');
    }
  }
  const active = !disabled && (focused || dragging);
  return (
    <>
      <div
        role="group"
        aria-label={label}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        data-testid={prefix + '-upload'}
        style={{
          padding: 12,
          borderRadius: 6,
          border: '1px dashed ' + (active ? '#D61F26' : '#bfbfbf'),
          background: active ? '#FFF1F0' : undefined,
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPaste={(event) => {
          if (disabled || !event.currentTarget.contains(document.activeElement)) return;
          const files = Array.from(event.clipboardData.files);
          if (!files.length) {
            setError('请粘贴图片文件');
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          accept(files);
        }}
        onDragOverCapture={(event) => {
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
          setDragging(!disabled);
        }}
        onDragLeave={(event) => {
          if (!(
            event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
          ))
            setDragging(false);
        }}
        onDropCapture={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDragging(false);
          accept(Array.from(event.dataTransfer.files));
        }}
      >
        <Upload
          multiple
          disabled={disabled}
          accept={types.join(',')}
          showUploadList={false}
          beforeUpload={(file, batch) => {
            if (file === batch[0]) accept(batch);
            return Upload.LIST_IGNORE;
          }}
        >
          <Button disabled={disabled} data-testid={prefix + '-choose'}>
            {label}
          </Button>
        </Upload>
        <div>{dragging ? '松开以上传图片' : '拖放图片，或聚焦此区域后按 Ctrl+V / Cmd+V 粘贴'}</div>
        <div>{hint}</div>
      </div>
      {error && <Alert type="error" title={error} showIcon />}
    </>
  );
}
