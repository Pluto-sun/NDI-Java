import { Alert, App, Button, Flex, Segmented, Space, Table, Tag, Upload } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import type { ImportTemplateFieldNote } from '../../shared/imports/context';
import { AppModal } from '../../shared/ui/AppModal';
import { ImportUploadPanel, ImportWizardModal } from '../../shared/ui/ImportWizardModal';
import { downloadBlob } from '../../shared/util/downloadAttachment';
import { formalApi, type Choice, type ImportRow, type Preview, type Result } from './api';
import { useFormalReference } from './useFormalReference';

// TODO(API): 接入后端导入模板字段配置接口返回正式项目已生效自定义备注
const FORMAL_PROJECT_FIELD_NOTES: ImportTemplateFieldNote[] = [
  {
    label: '统一项目名称',
    requirement: 'REQUIRED',
    customNote: '与合同/立项全称保持一致，不含首尾空格',
  },
  {
    label: '合同/业务编号',
    requirement: 'REQUIRED',
    customNote: '纯网络化填业务编号，含数字化/智能化填合同编号',
  },
  { label: '归属省分', requirement: 'REQUIRED', customNote: '按字典标准省分全称填写' },
  { label: '客户名称', requirement: 'REQUIRED', customNote: '填写最终客户全称' },
  { label: '签约年份', requirement: 'REQUIRED', customNote: '4 位年份，签约日期填写 YYYY-MM-DD' },
  {
    label: '合同签约总额（万元）',
    requirement: 'REQUIRED',
    customNote: '纯数字，保留最多 2 位小数',
  },
  {
    label: '四类产品金额（万元）',
    requirement: 'CONDITIONAL',
    customNote: '5G/格物/大数据/万悟至少一项大于 0，未使用填 0',
  },
  {
    label: '客户所属行业',
    requirement: 'CONDITIONAL',
    customNote: '按国标大类填写；已关联商机时可自动继承',
  },
  {
    label: '备注说明',
    requirement: 'OPTIONAL',
    customNote: '可填写特殊归属或双算说明，最多 200 字',
  },
];

export function FormalProjectImportPage({ isBypass }: { isBypass: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const { hasPermission } = usePermissions();
  const reference = useFormalReference();
  const [preview, setPreview] = useState<Preview>();
  const [result, setResult] = useState<Result>();
  const [choices, setChoices] = useState<Record<number, Choice['action']>>({});
  const [compare, setCompare] = useState<ImportRow>();
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('全部');
  const upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);
  const rows = preview?.rows ?? [];
  const errors = rows.filter((r) => r.errors.length);
  const conflicts = rows.filter((r) => r.existing);
  const missing = conflicts.filter((r) => !choices[r.rowNo]);
  const valid = rows.filter((r) => !r.errors.length);
  const canSubmit = isBypass || hasPermission('approvals:view');
  const handleClose = () => {
    if (!busy) navigate({ pathname: '/projects', search: location.search });
  };

  async function check(file: File) {
    upload.current?.abort();
    const controller = new AbortController();
    upload.current = controller;
    setBusy(true);
    setPreview(undefined);
    setChoices({});
    setFilter('全部');
    try {
      const data = await formalApi.preview(file, controller.signal);
      setPreview(data);
      setCompare(data.rows.find((r) => r.existing));
    } catch (e) {
      if (!controller.signal.aborted) message.error((e as Error).message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function submit() {
    if (!preview || busy || errors.length || missing.length) return;
    setBusy(true);
    try {
      const decisions = conflicts.map(({ rowNo }) => ({ rowNo, action: choices[rowNo] }));
      setResult(await formalApi.confirm(preview, decisions));
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function decide(action: Choice['action']) {
    if (!compare) return;
    setChoices({ ...choices, [compare.rowNo]: action });
    setCompare(missing.find((r) => r.rowNo !== compare.rowNo));
  }

  const incoming = compare?.incoming;
  const old = compare?.existing;
  const comparison =
    old && incoming
      ? [
          ['编号', old.refNo, incoming.refNo],
          ['统一项目名称', old.unifiedName, incoming.unifiedName],
          ['合同名称', old.contractName, incoming.contractName],
          ['签约项目来源组织', old.sourceOrg, incoming.sourceOrg],
          ['签约项目来源省分', old.sourceProvince, incoming.sourceProvince],
          [
            '签约计收归属省分',
            old.province,
            reference.provinces.find((p) => p.id === incoming.provinceId)?.name,
          ],
          ['归属地市', old.city, reference.cities.find((c) => c.id === incoming.cityId)?.name],
          ['合同总额（万元）', old.contractAmount, incoming.contractAmount],
          ['5G（万元）', old.products?.net5g, incoming.products.net5g],
          ['格物（万元）', old.products?.gewu, incoming.products.gewu],
          ['工业大数据（万元）', old.products?.bigData, incoming.products.bigData],
          ['万悟（万元）', old.products?.wangwu, incoming.products.wangwu],
          ['客户名称', old.customerName, incoming.customerName],
          ['负责人', old.owner, incoming.owner],
          [
            '客户所属行业',
            old.industry,
            incoming.industryCode ? reference.industries[incoming.industryCode] : undefined,
          ],
          ['应用场景', old.scenario, incoming.scenario],
          ['签约主体', old.signEntity, incoming.signEntity],
          ['签约日期', old.signDate, incoming.signDate],
        ].map(([field, before, after]) => ({ field, before: before ?? '—', after: after ?? '—' }))
      : [];

  return (
    <>
      <ImportWizardModal
        open
        step={preview ? 2 : 1}
        completed={!!result}
        submitting={busy}
        title="Excel 正式项目导入"
        closeLabel="关闭Excel 正式项目导入"
        onCancel={handleClose}
        data-testid="formal-import"
        footer={
          <Space>
            <Button disabled={busy} onClick={handleClose}>
              {result ? '完成' : '取消'}
            </Button>
            {preview && !result && (
              <>
                <Button disabled={busy} onClick={() => setPreview(undefined)}>
                  返回上传
                </Button>
                <Button
                  type="primary"
                  loading={busy}
                  disabled={!canSubmit || !!errors.length || !!missing.length}
                  onClick={() => void submit()}
                >
                  {isBypass ? '确认导入（免审直通落库）' : '暂存批次表并提交 1 张第 6 组审批单'}
                </Button>
              </>
            )}
          </Space>
        }
      >
        {result ? (
          <section aria-label="导入结果">
            <h2 tabIndex={-1}>第三步：导入结果</h2>
            <Alert
              type="success"
              showIcon
              title={
                result.status === 'PENDING'
                  ? '已暂存并提交 1 张批量导入审批单'
                  : result.status === 'SKIPPED'
                    ? '已全部跳过，未生成审批单'
                    : '已免审导入并记审计'
              }
              description={`共 ${rows.length} 条，已生效 ${result.affected} 条，跳过 ${result.skipped} 条${result.approvalId ? '，审批单号 ' + result.approvalId : ''}`}
            />
          </section>
        ) : !preview ? (
          <section aria-label="上传正式项目文件">
            <h2 tabIndex={-1}>第一步：上传正式项目 Excel 文件</h2>
            <ImportUploadPanel
              busy={busy}
              uploadAriaLabel="正式项目 Excel 文件"
              uploadHint="导入模板不含「是否标杆项目」与「行业版产品」字段，直接导入不反向建商机；命中同编号行仅允许选「覆盖（不累加）」或「跳过」。纯网络化填写业务编号，含数字化或智能化填写合同编号；按字典全称填写省市，签约日期填写 YYYY-MM-DD。错误行请在原文件修正后重新上传。"
              fieldNotes={FORMAL_PROJECT_FIELD_NOTES}
              onUploadFile={(file) => void check(file)}
              onDownloadTemplate={() =>
                void formalApi
                  .template()
                  .then((blob) => downloadBlob(blob, '正式项目导入模板.xlsx'))
                  .catch((e: Error) => message.error(e.message))
              }
            />
          </section>
        ) : (
          <section aria-label="预检与冲突处理">
            <h2 tabIndex={-1}>第二步：校验修正与冲突处理</h2>
            <Space orientation="vertical" size={10} style={{ width: '100%' }}>
              <Alert
                showIcon
                type={errors.length ? 'warning' : 'success'}
                title={`总计 ${rows.length} 条 · 预检通过 ${valid.length} 条 · 失败 ${errors.length} 条${conflicts.length ? ` · 命中已有编号 ${conflicts.length} 条（待选 ${missing.length} 条）` : ''}`}
              />
              <Flex justify="space-between" align="center" wrap="wrap" gap={8}>
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  options={['全部', '预检通过', '失败'].map((value, i) => ({
                    value,
                    label: value + '（' + [rows, valid, errors][i].length + '）',
                  }))}
                />
                <Upload
                  accept=".xlsx"
                  aria-label="重新上传正式项目 Excel 文件"
                  showUploadList={false}
                  disabled={busy}
                  beforeUpload={(file) => {
                    void check(file);
                    return false;
                  }}
                >
                  <Button loading={busy}>重新上传预检</Button>
                </Upload>
              </Flex>
              <Table<ImportRow>
                key={preview.id + filter}
                rowKey="rowNo"
                size="small"
                pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
                dataSource={filter === '失败' ? errors : filter === '预检通过' ? valid : rows}
                columns={[
                  {
                    title: '行号',
                    dataIndex: 'rowNo',
                    width: 64,
                    render: (v: number) => `第${v}行`,
                  },
                  {
                    title: '统一项目名称',
                    dataIndex: ['incoming', 'unifiedName'],
                    ellipsis: true,
                  },
                  { title: '合同/业务编号', dataIndex: ['incoming', 'refNo'], width: 145 },
                  {
                    title: '合同总额(万)',
                    dataIndex: ['incoming', 'contractAmount'],
                    width: 110,
                    align: 'right',
                  },
                  {
                    title: '校验结果',
                    width: 165,
                    render: (_, r) =>
                      r.errors.length ? (
                        r.errors.join('，')
                      ) : (
                        <Tag color={r.existing ? 'gold' : 'green'}>
                          {r.existing ? '命中已有编号' : '校验通过'}
                        </Tag>
                      ),
                  },
                  {
                    title: '处理策略',
                    width: 155,
                    render: (_, r) =>
                      r.errors.length ? (
                        '修正后重传'
                      ) : r.existing ? (
                        <Button type="link" disabled={busy} onClick={() => setCompare(r)}>
                          {choices[r.rowNo] === 'SKIP'
                            ? '跳过'
                            : choices[r.rowNo] === 'OVERWRITE'
                              ? '覆盖（不累加）'
                              : '对比并选择'}
                        </Button>
                      ) : (
                        '新增'
                      ),
                  },
                ]}
              />
            </Space>
          </section>
        )}
      </ImportWizardModal>
      <AppModal
        open={!!compare}
        width={780}
        title={`第 ${compare?.rowNo} 行 · 已有编号对比`}
        onCancel={() => setCompare(undefined)}
        footer={
          <Space>
            <Button onClick={() => decide('SKIP')}>跳过（保留已有）</Button>
            <Button
              type="primary"
              disabled={!hasPermission('projects:edit') || old?.pendingApproval}
              onClick={() => decide('OVERWRITE')}
            >
              覆盖（不累加）
            </Button>
          </Space>
        }
      >
        {old?.nameLocked && !incoming?.confirmName && (
          <Alert type="info" title="已有统一项目名称已锁定，覆盖后保留原名称。" />
        )}
        <Table
          size="small"
          rowKey="field"
          pagination={false}
          dataSource={comparison}
          columns={[
            { title: '字段', dataIndex: 'field' },
            { title: '已有项目', dataIndex: 'before' },
            { title: '本次导入', dataIndex: 'after' },
          ]}
        />
      </AppModal>
    </>
  );
}
