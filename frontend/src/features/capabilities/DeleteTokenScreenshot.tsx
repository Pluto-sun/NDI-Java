import { Button } from 'antd';
import { useRef, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import { AppModal } from '../../shared/ui/AppModal';
import { Feedback } from '../../shared/ui/Feedback';
import { confirmDanger } from '../../shared/ui/feedbackService';
import { errorText, type Token } from './intelligenceModel';
import { deleteLiveAgentTokenScreenshot } from './tokenScreenshot';

type Target = { agent: string; token: string; month: string; document: string };

export function DeleteTokenScreenshot({
  agent,
  item,
  onDelete,
  onConflict,
  onOpen,
}: {
  agent: string;
  item: Token;
  onDelete: () => void;
  onConflict: (message: string) => void;
  onOpen: () => void;
}) {
  const [target, setTarget] = useState<Target>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  async function confirm() {
    if (!target || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await deleteLiveAgentTokenScreenshot(target.agent, target.token, target.document);
      setTarget(undefined);
      onDelete();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setTarget(undefined);
        onConflict(errorText(cause));
      } else setError(errorText(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      {item.screenshotId && (
        <Button
          type="link"
          danger
          disabled={busy}
          data-testid="token-image-delete"
          onClick={() => {
            if (!item.screenshotId) return;
            onOpen();
            setError('');
            setTarget({ agent, token: item.id, month: item.month, document: item.screenshotId });
          }}
        >
          删除截图
        </Button>
      )}
      {target && (
        <AppModal
          open
          {...confirmDanger('确认删除截图')}
          submitting={busy}
          actionTestIds={{ submit: 'token-delete-confirm', cancel: 'token-delete-cancel' }}
          onCancel={() => setTarget(undefined)}
          onOk={confirm}
        >
          <p>确认删除 {target.month} 的截图？仅删除该截图，月度用量保留。</p>
          {error && <Feedback tone="error">{error}</Feedback>}
        </AppModal>
      )}
    </>
  );
}
