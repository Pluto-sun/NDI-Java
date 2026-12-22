import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { useCapabilityQuery } from './useCapabilityQuery';
import { Input as AntInput } from 'antd';
import { FilterForm } from '../../shared/ui/FilterForm';
import { locationOptions, useLedgerFilterDraft } from '../../shared/ui/ledgerFilters';
import { MultiSelect } from '../../shared/ui/MultiSelect';

import { Reference } from './deploymentModel';
export function DeploymentFilters({
  reference,
  loading,
}: {
  reference: Reference;
  loading: boolean;
}) {
  const [params, setParams] = useCapabilityQuery('gewu');
  const draft = useLedgerFilterDraft(params.toString());
  const cities = reference.cities ?? [];
  const cityFilter = locationOptions(draft.values('provinceId'), cities, draft.values('cityId'));
  return (
    <FilterForm
      aria-label={'格物部署筛选'}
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
          name: '省分',
          label: '省分',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <MultiSelect
                label="省分"
                values={draft.values('provinceId')}
                options={reference.provinces.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(values) => draft.provinces(values, cities)}
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '地市',
          label: '地市',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <MultiSelect
                label="地市"
                {...cityFilter}
                onChange={(values) => draft.change('cityId', values)}
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '部署版本',
          label: '部署版本',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <AntInput
                aria-label="部署版本"
                maxLength={100}
                value={draft.text('deploymentVersion')}
                onChange={(e) => draft.change('deploymentVersion', e.target.value)}
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '上一周期设备接入',
          label: '上一周期设备接入',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <MultiSelect
                label="上一周期设备接入"
                minWidth={0}
                values={draft.values('connected')}
                options={['是', '否'].map((label) => ({ value: label, label }))}
                onChange={(values) => draft.change('connected', values)}
              />
            </div>
          ),
        },
        {
          type: 'custom',
          name: '关键词',
          label: '关键词',
          render: () => (
            <div style={{ minWidth: 0 }}>
              <AntInput
                aria-label="关键词"
                placeholder="项目、客户或接口人"
                maxLength={300}
                value={draft.text('search')}
                onChange={(e) => draft.change('search', e.target.value)}
              />
            </div>
          ),
        },
      ]}
    />
  );
}
