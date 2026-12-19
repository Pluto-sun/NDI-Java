import { Card, Col, Form, Input, Row, Typography } from 'antd';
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
    <Card
      size="small"
      variant="outlined"
      title="产品金额（万元）"
      aria-label="产品金额"
      style={{ backgroundColor: '#FFFFFF', borderColor: '#EAECEF' }}
    >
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
              <Card size="small" type="inner" title={product.label} style={{ height: '100%' }}>
                {product.fields.map((key) => {
                  const label = key.endsWith('OrderAmount')
                    ? '政企运营平台预计下单金额'
                    : '数智业务管理系统预计计收金额';
                  return (
                    <Form.Item key={key} label={label} style={{ marginBottom: 10 }}>
                      <Input
                        aria-label={`${product.label}-${label}`}
                        disabled={busy}
                        inputMode="decimal"
                        maxLength={21}
                        placeholder="未填写"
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
              </Card>
            </Col>
          );
        })}
      </Row>
    </Card>
  );
}
