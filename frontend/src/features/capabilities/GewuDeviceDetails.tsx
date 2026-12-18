import { usePermissions } from '../../shared/auth/PermissionContext';
import { CapabilityFormError } from './CapabilityFormError';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { requestAt, jsonBody } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Modal } from '../../shared/ui/Modal';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { ListPagination } from '../../shared/ui/ListPagination';
import { CapabilityAttachments, type CapabilityFile } from './CapabilityAttachments';
import './device-review.css';
export const deviceFields = [
  '接入设备名称',
  '当月新增接入设备数量',
  '设备厂商名称',
  '设备是否可直接连网',
  '设备连网方式',
  '接入协议（平台侧）',
  '接入协议（设备侧）',
  '协议插件',
  '日均数据采集量（条）',
  '使用物模型名称',
  '物模型 TDL',
  '所属工厂',
  '所属车间',
  '所属产线',
  '主要工艺',
];
const required = new Set([
  '接入设备名称',
  '当月新增接入设备数量',
  '设备是否可直接连网',
  '设备连网方式',
  '接入协议（平台侧）',
  '接入协议（设备侧）',
  '日均数据采集量（条）',
  '使用物模型名称',
]);
const counts = new Set(['当月新增接入设备数量', '日均数据采集量（条）']);
interface Device {
  id: string;
  month: string;
  fields: Record<string, string>;
  version: number;
}
interface Listing {
  items: Device[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  canMaintain: boolean;
  canDelete: boolean;
}
export function GewuDeviceDetails({ parent }: { parent: string }) {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('capability.gewu_devices:edit');
  const canDelete = hasPermission('capability.gewu_devices:delete');
  const root = `/api/v1/capability/gewu-deployments/${parent}/devices`;
  const [params, setParams] = useSearchParams();
  const month = params.get('deviceMonth') ?? '',
    page = Number(params.get('devicePage') ?? 0);
  const [filter, setFilter] = useState(month),
    [editing, setEditing] = useState<Device | null | undefined>(),
    [deleting, setDeleting] = useState<Device | null>(null),
    [viewing, setViewing] = useState<Device | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const load = useCallback(
    (signal: AbortSignal) =>
      requestAt<Listing>(root, '?' + new URLSearchParams({ month, page: String(page) }), {
        signal,
      }),
    [root, month, page],
  );
  const result = useLiveQuery(load, '设备明细加载失败');
  useEffect(() => {
    if (params.get('device') === 'new' && canEdit && result.data?.canMaintain) {
      setEditing(null);
      const next = new URLSearchParams(params);
      next.delete('device');
      setParams(next, { replace: true });
    }
  }, [params, result.data, setParams]);
  const update = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };
  return (
    <section className="panel device-detail-panel">
      <div className="panel-top">
        <h2 className="title-with-tip">
          设备明细
          <InfoTooltip content="独立登记每月设备，不回写部署汇总。" label="设备明细登记说明" />
        </h2>
        {canEdit && result.data?.canMaintain && (
          <button className="primary-button compact-button" onClick={() => setEditing(null)}>
            新增明细
          </button>
        )}
      </div>
      <form
        className="filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          update({ deviceMonth: filter, devicePage: '' });
        }}
      >
        <label className="filter-w-date">
          统计月份
          <MonthPicker value={filter} onChange={setFilter} aria-label="统计月份筛选" />
        </label>
        <div className="filter-actions">
          <button className="secondary-button">查询明细</button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setFilter('');
              update({ deviceMonth: '', devicePage: '' });
            }}
          >
            重置
          </button>
        </div>
      </form>
      {(result.error || error) && <Feedback tone="error">{result.error || error}</Feedback>}
      {result.busy && !result.data && <Loading />}
      <div className="table-scroll device-table">
        <table aria-label="格物设备明细">
          <thead>
            <tr>
              {[
                '统计月份',
                '接入设备名称',
                '当月新增数量',
                '设备厂商',
                '连网',
                '连网方式',
                '平台侧协议',
                '设备侧协议',
                '日均数据采集量',
                '物模型',
                '操作',
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.data?.items.map((d) => (
              <tr key={d.id}>
                <td>{d.month}</td>
                {[
                  '接入设备名称',
                  '当月新增接入设备数量',
                  '设备厂商名称',
                  '设备是否可直接连网',
                  '设备连网方式',
                  '接入协议（平台侧）',
                  '接入协议（设备侧）',
                  '日均数据采集量（条）',
                  '使用物模型名称',
                ].map((k) => (
                  <td key={k} title={d.fields[k]}>
                    {d.fields[k] || '—'}
                  </td>
                ))}
                <td>
                  <div className="inline-actions">
                    <button className="text-button" onClick={() => setViewing(d)}>
                      查看
                    </button>
                    {canEdit && result.data?.canMaintain && (
                      <button className="text-button" onClick={() => setEditing(d)}>
                        修改
                      </button>
                    )}
                    {canDelete && result.data?.canDelete && (
                      <button className="text-button danger" onClick={() => setDeleting(d)}>
                        删除
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.data && (
        <ListPagination
          label="设备明细"
          page={page}
          totalPages={result.data.totalPages}
          totalElements={result.data.totalElements}
          onPageChange={(p) => update({ devicePage: String(p) })}
        />
      )}{' '}
      {editing !== undefined && (
        <DeviceEditor
          item={editing}
          onClose={() => setEditing(undefined)}
          save={async (input) => {
            await requestAt(root, editing ? '/' + editing.id : '', {
              method: editing ? 'PUT' : 'POST',
              ...jsonBody(editing ? { version: editing.version, device: input } : input),
            });
            setEditing(undefined);
            await result.refresh();
          }}
        />
      )}
      {viewing && (
        <Modal title="设备明细详情" className="ledger-form-modal" onClose={() => setViewing(null)}>
          <dl className="facts">
            <div>
              <dt>统计月份</dt>
              <dd>{viewing.month}</dd>
            </div>
            {deviceFields.map((f) => (
              <div
                key={f}
                className={f === '物模型 TDL' || f === '主要工艺' ? 'facts-span-full' : undefined}
              >
                <dt>{f}</dt>
                <dd>{viewing.fields[f] || '—'}</dd>
              </div>
            ))}
          </dl>
          <DeviceFiles
            endpoint={root + '/' + viewing.id + '/files'}
            editable={canEdit && !!result.data?.canMaintain}
          />
        </Modal>
      )}
      {deleting && (
        <Modal title="确认删除设备明细" busy={busy} onClose={() => setDeleting(null)}>
          <p>确认删除 {deleting.fields['接入设备名称']} 及其附件？</p>
          <button
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await requestAt(root, `/${deleting.id}?version=${deleting.version}`, {
                  method: 'DELETE',
                });
                setDeleting(null);
                await result.refresh();
              } catch (e) {
                setError(e instanceof Error ? e.message : '删除失败');
              } finally {
                setBusy(false);
              }
            }}
          >
            确认删除
          </button>
        </Modal>
      )}
    </section>
  );
}
export function DeviceFiles({ endpoint, editable }: { endpoint: string; editable: boolean }) {
  const load = useCallback(
    async (signal: AbortSignal) =>
      Promise.all(
        ['PHOTO', 'MATERIAL'].map((k) =>
          requestAt<CapabilityFile[]>(endpoint, '/' + k, { signal }),
        ),
      ),
    [endpoint],
  );
  const result = useLiveQuery(load, '附件加载失败');
  return (
    <>
      {result.error && <Feedback tone="error">{result.error}</Feedback>}
      {result.data &&
        ['PHOTO', 'MATERIAL'].map((k, i) => (
          <CapabilityAttachments
            key={k}
            endpoint={endpoint + '/' + k}
            files={result.data![i]}
            editable={editable}
            refresh={result.refresh}
            maxMB={10}
            images={k === 'PHOTO'}
            label={k === 'PHOTO' ? '设备照片' : '设备说明资料'}
          />
        ))}
    </>
  );
}
export function DeviceEditor({
  item,
  onClose,
  save,
}: {
  item: Device | null;
  onClose: () => void;
  save: (input: { month: string; fields: Record<string, string> }) => Promise<void>;
}) {
  const [month, setMonth] = useState(item?.month ?? ''),
    [values, setValues] = useState(item?.fields ?? {}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal
      title={item ? '修改设备明细' : '新增设备明细'}
      className="ledger-form-modal"
      busy={busy}
      onClose={onClose}
    >
      <form
        className="device-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            if (!month) throw new Error('统计月份必填');
            for (const k of required) if (!values[k]?.trim()) throw new Error(k + '必填');
            for (const k of counts)
              if (
                !/^[0-9]+$/.test(values[k] ?? '') ||
                BigInt(values[k]) <= 0n ||
                BigInt(values[k]) > 2147483647n
              )
                throw new Error(k + '须为 1–2147483647 的正整数');
            await save({ month, fields: values });
          } catch (e) {
            setError(e instanceof Error ? e.message : '保存失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <CapabilityFormError message={error} />
        <p className="subtle">文本最多 500 字，物模型 TDL 最多 2000 字。数量范围 1–2147483647。</p>
        <div className="facts-form facts-form-wide-label">
          <div className="facts-form-item">
            <span className="facts-form-label">统计月份 *</span>
            <div className="facts-form-control">
              <MonthPicker value={month} onChange={setMonth} required aria-label="统计月份" />
            </div>
          </div>
          {deviceFields.map((k) => {
            const full = k === '物模型 TDL' || k === '主要工艺';
            return (
              <label
                key={k}
                className={full ? 'facts-form-item facts-span-full' : 'facts-form-item'}
              >
                <span className="facts-form-label">
                  {k}
                  {required.has(k) ? ' *' : '（选填）'}
                </span>
                <span className="facts-form-control">
                  {k === '设备是否可直接连网' ? (
                    <Select
                      required
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    >
                      <option value="">请选择</option>
                      <option>是</option>
                      <option>否</option>
                    </Select>
                  ) : k === '物模型 TDL' ? (
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    />
                  ) : (
                    <input
                      autoComplete="off"
                      required={required.has(k)}
                      inputMode={counts.has(k) ? 'numeric' : 'text'}
                      maxLength={500}
                      value={values[k] ?? ''}
                      onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                    />
                  )}
                </span>
              </label>
            );
          })}
        </div>
        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button className="primary-button" disabled={busy}>
            {busy ? '保存中…' : '保存明细'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
