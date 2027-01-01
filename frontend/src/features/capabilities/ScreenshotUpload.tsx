import { Button, Image, Space } from 'antd';
import { useEffect, useState } from 'react';
import { ImageInput } from '../../shared/ui/ImageInput';
import { photoRule } from '../../shared/ui/imageBatch';

export function ScreenshotUpload({
  busy,
  image,
  onChange,
}: {
  busy: boolean;
  image?: File;
  onChange: (image?: File) => void;
}) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  return (
    <>
      <ImageInput
        key={image ? 'pending' : 'empty'}
        prefix="token-image"
        label="选择截图"
        hint="PNG / JPEG，限 1 张，≤ 20 MB"
        disabled={busy}
        count={image ? 1 : 0}
        validate={photoRule(20, 1)}
        onFiles={(files) => onChange(files[0])}
      />
      {image && (
        <Space>
          <Image
            src={src}
            width={90}
            height={72}
            style={{ objectFit: 'contain' }}
            alt={image.name}
          />
          {image.name}
          <Button
            type="link"
            disabled={busy}
            data-testid="token-image-remove"
            onClick={() => onChange()}
          >
            移除待传截图
          </Button>
        </Space>
      )}
    </>
  );
}
