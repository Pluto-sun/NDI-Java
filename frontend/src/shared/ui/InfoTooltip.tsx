import { InfoCircleOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import type { TooltipProps } from 'antd';

const ALIGN_PLACEMENT: Record<'left' | 'center' | 'right', TooltipProps['placement']> = {
  left: 'bottomLeft',
  center: 'top',
  right: 'bottomRight',
};

/** 轻量 ⓘ 规则/来源说明悬浮提示，基于 Antd 6 Tooltip 防止被面板或弹窗裁切。 */
export function InfoTooltip({
  content,
  label = '查看说明',
  align = 'center',
}: {
  content: string;
  label?: string;
  align?: 'left' | 'center' | 'right';
}) {
  return (
    <Tooltip
      title={content}
      placement={ALIGN_PLACEMENT[align]}
      trigger={['hover', 'focus', 'click']}
    >
      <Button
        type="text"
        size="small"
        aria-label={label}
        icon={<InfoCircleOutlined style={{ fontSize: 14, color: '#5A606D' }} />}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        className="ndi-antd-scope"
        style={{
          width: 22,
          height: 22,
          minWidth: 22,
          padding: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          verticalAlign: 'middle',
        }}
      />
    </Tooltip>
  );
}
