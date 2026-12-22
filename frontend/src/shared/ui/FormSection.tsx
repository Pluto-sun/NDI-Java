import { Flex, Typography, theme } from 'antd';
import type { ReactNode } from 'react';

export function FormSection({
  title,
  extra,
  description,
  children,
}: {
  title: ReactNode;
  extra?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  const { token } = theme.useToken();
  return (
    <section aria-label={typeof title === 'string' ? title : undefined}>
      <Flex
        align="center"
        justify="space-between"
        style={{
          borderBottom: '1px solid ' + token.colorBorderSecondary,
          paddingBlock: 7,
          marginBottom: 12,
        }}
      >
        <Typography.Text
          strong
          style={{
            fontSize: 14,
            borderInlineStart: '3px solid ' + token.colorPrimary,
            paddingInlineStart: 8,
          }}
        >
          {title}
        </Typography.Text>
        {extra}
      </Flex>
      {description && (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
          {description}
        </Typography.Paragraph>
      )}
      {children}
    </section>
  );
}

// 动态字段按原顺序拼成完整行。长名称优先双列，避免剩余四项拆成三加一。
export function formColumns(
  fields: readonly string[],
  multiline: (field: string) => boolean = () => false,
) {
  const controls = fields.filter((field) => !multiline(field));
  const spans = new Map<string, number>();
  for (let index = 0; index < controls.length;) {
    const remaining = controls.length - index;
    const hasName = controls.slice(index, index + 3).some((field) => /名称|部署地点/.test(field));
    const count = remaining <= 3 ? remaining : remaining === 4 || hasName ? 2 : 3;
    for (const field of controls.slice(index, index + count)) spans.set(field, 6 / count);
    index += count;
  }
  return [...controls, ...fields.filter(multiline)].map((field) => ({
    field,
    style: { gridColumn: 'span ' + (spans.get(field) ?? 6) },
  }));
}
