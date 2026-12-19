import { Tooltip } from 'antd';
import type { CSSProperties, ReactNode } from 'react';

export function TruncatedText({
  text,
  children,
  twoLines = false,
}: {
  text: string;
  children?: ReactNode;
  twoLines?: boolean;
}) {
  const style: CSSProperties = twoLines
    ? {
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        wordBreak: 'break-word',
      }
    : {
        display: 'block',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      };

  return (
    <Tooltip title={text || undefined} placement="topLeft">
      <span className={twoLines ? 'cell-text cell-text-two' : 'cell-text'} style={style}>
        {children ?? text}
      </span>
    </Tooltip>
  );
}
