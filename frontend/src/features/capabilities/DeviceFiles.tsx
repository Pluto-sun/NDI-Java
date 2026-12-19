import { useCallback } from 'react';
import { requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';

import { Feedback } from '../../shared/ui/Feedback';
import { CapabilityAttachments, type CapabilityFile } from './CapabilityAttachments';

export function DeviceFiles({ endpoint, editable }: { endpoint: string; editable: boolean }) {
  const load = useCallback(
    async (signal: AbortSignal) =>
      Promise.all(
        ['PHOTO', 'MATERIAL'].map((k) =>
          requestAt<CapabilityFile[]>(endpoint, '/' + k, { signal }),
        ),
      ),
    [endpoint],
  );
  const result = useLiveQuery(load, '附件加载失败');
  return (
    <>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {result.data &&
        ['PHOTO', 'MATERIAL'].map((k, i) => (
          <CapabilityAttachments
            key={k}
            endpoint={endpoint + '/' + k}
            files={result.data![i]}
            editable={editable}
            refresh={result.refresh}
            maxMB={10}
            images={k === 'PHOTO'}
            label={k === 'PHOTO' ? '设备照片' : '设备说明资料'}
          />
        ))}
    </>
  );
}
