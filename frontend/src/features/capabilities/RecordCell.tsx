import { Tooltip } from 'antd';
import { useState } from 'react';

export function RecordCell({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip title={text} trigger={['focus', 'hover']} open={open} onOpenChange={setOpen}>
      <span
        className="cell-text cell-text-two"
        style={{ overflow: 'hidden' }}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        {text}
      </span>
    </Tooltip>
  );
}
