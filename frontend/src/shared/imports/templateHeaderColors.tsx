import { Space, Typography } from 'antd';

export type TemplateFieldRequirement = 'REQUIRED' | 'CONDITIONAL' | 'OPTIONAL';

export interface HeaderColorMeta {
  level: TemplateFieldRequirement;
  label: string;
  bg: string;
  color: string;
  border: string;
  description: string;
}

/** Q3A 锁定三色表头规范：配置页、预览表头及导出 Excel 表头三处完全一致。 */
export const TEMPLATE_HEADER_COLORS: Record<TemplateFieldRequirement, HeaderColorMeta> = {
  REQUIRED: {
    level: 'REQUIRED',
    label: '必填',
    bg: '#FFF1F0',
    color: '#CF1322',
    border: '#FFA39E',
    description: '系统必填字段，锁定不可隐藏',
  },
  CONDITIONAL: {
    level: 'CONDITIONAL',
    label: '条件必填',
    bg: '#FFF7E6',
    color: '#D46B08',
    border: '#FFD591',
    description: '满足特定业务条件时必填',
  },
  OPTIONAL: {
    level: 'OPTIONAL',
    label: '选填',
    bg: '#F0F5FF',
    color: '#2F54EB',
    border: '#ADC6FF',
    description: '按需填写，支持管理员启用或隐藏',
  },
};

export const TEMPLATE_HEADER_LEVELS: TemplateFieldRequirement[] = [
  'REQUIRED',
  'CONDITIONAL',
  'OPTIONAL',
];

export function TemplateHeaderLegend({
  compact = false,
  account = false,
}: {
  compact?: boolean;
  account?: boolean;
}) {
  return (
    <Space size={compact ? 8 : 12} wrap align="center" data-testid="import-template-color-legend">
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        表头色标图例：
      </Typography.Text>
      {TEMPLATE_HEADER_LEVELS.map((level) => {
        const meta = account
          ? {
              ...TEMPLATE_HEADER_COLORS[level],
              label: {
                REQUIRED: '系统必填',
                CONDITIONAL: '配置必填',
                OPTIONAL: '选填或按角色校验',
              }[level],
              description: '账号模板六列均不可隐藏',
            }
          : TEMPLATE_HEADER_COLORS[level];
        return (
          <span
            key={level}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: compact ? '1px 8px' : '2px 10px',
              borderRadius: 4,
              background: meta.bg,
              color: meta.color,
              border: `1px solid ${meta.border}`,
              fontSize: 12,
              fontWeight: 500,
              lineHeight: '18px',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: meta.color,
                display: 'inline-block',
              }}
            />
            <span>{meta.label}</span>
            {!compact && (
              <span style={{ fontWeight: 400, opacity: 0.85 }}>
                ({meta.bg} / {meta.color})
              </span>
            )}
          </span>
        );
      })}
    </Space>
  );
}
