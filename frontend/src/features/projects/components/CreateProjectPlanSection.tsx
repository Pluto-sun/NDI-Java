import { Card, Checkbox, Col, Form, Input, Row, Select, Space } from 'antd';
import { MonthPicker } from '../../../shared/ui/MonthPicker';
import type { ReferenceData } from '../../../shared/projects/types';

export function CreateProjectPlanSection({
  reference,
  responsibleText,
  signingSubjectCode,
  plannedBidMonth,
  applicationScenarioCodes,
  categories,
  initialProgress,
  nextAction,
  onChangeResponsibleText,
  onChangeSigningSubjectCode,
  onChangePlannedBidMonth,
  onChangeApplicationScenarioCodes,
  onChangeCategories,
  onChangeInitialProgress,
  onChangeNextAction,
}: {
  reference: ReferenceData;
  responsibleText: string;
  signingSubjectCode: 'PROVINCE_SIGN' | 'DS_SIGN';
  plannedBidMonth: string;
  applicationScenarioCodes: string[];
  categories: Record<string, string>;
  initialProgress: string;
  nextAction: string;
  onChangeResponsibleText: (value: string) => void;
  onChangeSigningSubjectCode: (value: 'PROVINCE_SIGN' | 'DS_SIGN') => void;
  onChangePlannedBidMonth: (value: string) => void;
  onChangeApplicationScenarioCodes: (codes: string[]) => void;
  onChangeCategories: (
    updater: (current: Record<string, string>) => Record<string, string>,
  ) => void;
  onChangeInitialProgress: (value: string) => void;
  onChangeNextAction: (value: string) => void;
}) {
  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>责任信息</span>}
        style={{ borderColor: '#EAECEF' }}
      >
        <Row gutter={[16, 4]}>
          <Col span={16}>
            <Form.Item label="项目负责人" required>
              <Input.TextArea
                rows={2}
                maxLength={10100}
                value={responsibleText}
                onChange={(event) => onChangeResponsibleText(event.target.value)}
                placeholder="至少一位；多人以分号分隔，例如：张三；李四。创建后在详情配置职责与账号。"
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="签约主体">
              <Select
                value={signingSubjectCode}
                options={[
                  { value: 'PROVINCE_SIGN', label: '省分签约' },
                  { value: 'DS_SIGN', label: '数科签约' },
                ]}
                onChange={(val) =>
                  onChangeSigningSubjectCode(val === 'DS_SIGN' ? 'DS_SIGN' : 'PROVINCE_SIGN')
                }
              />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>规划信息（选填）</span>}
        style={{ borderColor: '#EAECEF' }}
      >
        <Row gutter={[16, 4]}>
          <Col span={8}>
            <Form.Item label="拟招标月份">
              <MonthPicker
                aria-label="拟招标月份"
                value={plannedBidMonth}
                onChange={onChangePlannedBidMonth}
              />
            </Form.Item>
          </Col>
          <Col span={16}>
            <Form.Item label="应用场景（可多选）">
              <Checkbox.Group
                value={applicationScenarioCodes}
                options={reference.applicationScenarios.map((item) => ({
                  value: item.code,
                  label: item.label,
                }))}
                onChange={(checked) => onChangeApplicationScenarioCodes(checked.map(String))}
              />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>三化分类金额</span>}
        style={{ borderColor: '#EAECEF' }}
      >
        <Row gutter={[12, 12]}>
          {reference.categories.map((item) => {
            const checked = item.code in categories;
            return (
              <Col key={item.code} span={12}>
                <div
                  style={{
                    border: '1px solid #EAECEF',
                    borderRadius: 6,
                    padding: '10px 12px',
                    height: '100%',
                  }}
                >
                  <Checkbox
                    checked={checked}
                    onChange={(event) =>
                      onChangeCategories((current) => {
                        const next = { ...current };
                        if (event.target.checked) next[item.code] = '';
                        else delete next[item.code];
                        return next;
                      })
                    }
                  >
                    {item.label}
                  </Checkbox>
                  {checked && (
                    <Form.Item
                      label="预计金额（万元）"
                      required
                      style={{ marginTop: 8, marginBottom: 0 }}
                    >
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="tabular-nums"
                        value={categories[item.code]}
                        onChange={(event) =>
                          onChangeCategories((current) => ({
                            ...current,
                            [item.code]: event.target.value,
                          }))
                        }
                      />
                    </Form.Item>
                  )}
                </div>
              </Col>
            );
          })}
        </Row>
      </Card>

      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>首条进展</span>}
        style={{ borderColor: '#EAECEF' }}
      >
        <Row gutter={[16, 4]}>
          <Col span={12}>
            <Form.Item label="项目进展" required>
              <Input.TextArea
                rows={2}
                value={initialProgress}
                onChange={(event) => onChangeInitialProgress(event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="下一步动作" required>
              <Input.TextArea
                rows={2}
                value={nextAction}
                onChange={(event) => onChangeNextAction(event.target.value)}
              />
            </Form.Item>
          </Col>
        </Row>
      </Card>
    </Space>
  );
}
