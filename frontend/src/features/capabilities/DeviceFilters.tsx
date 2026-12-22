import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { useCapabilityQuery } from './useCapabilityQuery';
import { Input as AntInput } from 'antd';
import { FilterForm } from '../../shared/ui/FilterForm';
import { useLedgerFilterDraft } from '../../shared/ui/ledgerFilters';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';
import { Reference } from './deviceListModel';
export function DeviceFilters({
  reference,
  loading,
}: {
  reference: Reference | undefined;
  loading: boolean;
}) {
  const [params, setParams] = useCapabilityQuery('gewu-devices');
  const draft = useLedgerFilterDraft(params.toString());
  return (
    <FilterForm
      aria-label={'设备明细筛选'}
      defaultVisibleCount={4}
      loading={loading}
      onReset={() => {
        draft.reset();
        setParams(withLedgerSize(params));
      }}
      onSearch={() => {
        setParams(draft.apply());
      }}
      items={[
        {
          type: 'custom',
          name: '起始统计月份',
          label: '起始统计月份',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <MonthPicker
                value={draft.text('from')}
                onChange={(v) => draft.change('from', v)}
                aria-label="起始统计月份"
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '结束统计月份',
          label: '结束统计月份',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <MonthPicker
                value={draft.text('to')}
                onChange={(v) => draft.change('to', v)}
                aria-label="结束统计月份"
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '省份',
          label: '省份',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <Select
                value={draft.text('provinceId')}
                onChange={(e) => draft.change('provinceId', e.target.value)}
              >
                <option value="">全部省份</option>
                {reference?.provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          ),
        },
        {
          type: 'custom',
          name: '项目名称',
          label: '项目名称',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <AntInput
                aria-label="项目名称"
                maxLength={300}
                value={draft.text('project')}
                onChange={(e) => draft.change('project', e.target.value)}
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '客户名称',
          label: '客户名称',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <AntInput
                aria-label="客户名称"
                maxLength={300}
                value={draft.text('customer')}
                onChange={(e) => draft.change('customer', e.target.value)}
              />
            </div>
          ),
        },
      ]}
    />
  );
}
