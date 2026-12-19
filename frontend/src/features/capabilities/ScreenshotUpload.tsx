import { Button, Upload } from 'antd';
export function ScreenshotUpload({
  busy,
  onChange,
}: {
  busy: boolean;
  onChange: (image?: File) => void;
}) {
  return (
    <Upload
      disabled={busy}
      maxCount={1}
      accept="image/png,image/jpeg"
      beforeUpload={(file) => {
        onChange(file);
        return false;
      }}
      onRemove={() => onChange()}
    >
      <Button disabled={busy}>选择截图</Button>
    </Upload>
  );
}
