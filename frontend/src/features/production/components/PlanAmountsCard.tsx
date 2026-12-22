import { FormSection } from '../../../shared/ui/OverlayShell';
import { Col, Form, Input, Row, Typography } from 'antd';
import { expandScientificAmount, formatAmountUnits, parseAmountUnits } from '../amounts';
import { categories, type AmountField, type PlanValues } from '../api';

export function PlanAmountsCard({
  values,
  busy,
  onChange,
}: {
  values: PlanValues;
  busy: boolean;
  onChange: (key: AmountField, value: string | null) => void;
}) {
  return (
    <FormSection title="产品金额（万元）">
      <Row gutter={[12, 12]}>
        {categories.map((product) => {
          const amounts = product.fields
            .map((key) => values[key])
            .filter((value) => value !== null);
          const units = amounts.map((value) => parseAmountUnits(expandScientificAmount(value)));
          const total =
            units.length && units.every((value) => value !== null)
              ? formatAmountUnits(units.reduce<bigint>((sum, value) => sum + (value ?? 0n), 0n))
              : '-';
          return (
            <Col key={product.code} span={12}>
              <FormSection title={product.label}>
                {product.fields.map((key) => {
                  const label = key.endsWith('OrderAmount')
                    ? '政企运营平台预计下单金额'
                    : '数智业务管理系统预计计收金额';
                  return (
                    <Form.Item key={key} label={label}>
                      <Input
                        aria-label={`${product.label}-${label}`}
                        disabled={busy}
                        inputMode="decimal"
                        maxLength={21}
                        placeholder="请选择"
                        value={values[key] ?? ''}
                        onChange={(event) => onChange(key, event.target.value.trim() || null)}
                        onBlur={(event) =>
                          onChange(key, expandScientificAmount(event.target.value) || null)
                        }
                      />
                    </Form.Item>
                  );
                })}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px solid #EAECEF',
                    paddingTop: 8,
                  }}
                >
                  <Typography.Text type="secondary">总排产金额</Typography.Text>
                  <output
                    aria-label={`${product.label}总排产金额`}
                    className="tabular-nums"
                    style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                  >
                    {total}
                  </output>
                </div>
              </FormSection>
            </Col>
          );
        })}
      </Row>
    </FormSection>
  );
}
