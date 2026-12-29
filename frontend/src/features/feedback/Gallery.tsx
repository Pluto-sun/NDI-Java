import { Alert, Image, Spin, Button } from 'antd';
import { useEffect, useState } from 'react';
import type { Feedback } from './types';
import { download } from './api';
import { errorText } from './rules';

export function Gallery({
  row,
  management = false,
  countOnly = false,
}: {
  row: Feedback;
  management?: boolean;
  countOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  const [error, setError] = useState('');
  const active = !countOnly || open;
  useEffect(() => {
    if (!active || !row.images.length) return;
    const c = new AbortController();
    setUrls([]);
    setError('');
    Promise.all(row.images.map((image) => download(row.id, image.id, management, c.signal)))
      .then((data) => {
        if (!c.signal.aborted) setUrls(data.map((item) => item.downloadUrl));
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      });
    return () => c.abort();
  }, [row, management, active]);
  if (!row.images.length) return countOnly ? '0' : null;
  return (
    <>
      {countOnly && (
        <Button type="link" data-testid="feedback-images-open" onClick={() => setOpen(true)}>
          {row.images.length} 张
        </Button>
      )}
      {active &&
        (error ? (
          <Alert type="error" title={error} closable onClose={() => setOpen(false)} />
        ) : !urls.length ? (
          <Spin size="small" />
        ) : countOnly ? (
          <Image.PreviewGroup items={urls} preview={{ open, onOpenChange: setOpen }} />
        ) : (
          <Image.PreviewGroup>
            {urls.map((src, i) => (
              <Image
                key={row.images[i].id}
                alt={row.images[i].originalName}
                width={80}
                height={64}
                style={{ objectFit: 'cover' }}
                src={src}
              />
            ))}
          </Image.PreviewGroup>
        ))}
    </>
  );
}
