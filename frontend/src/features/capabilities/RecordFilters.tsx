import { withLedgerSize } from '../../shared/ui/ledgerFilters';
import { useCapabilityQuery } from './useCapabilityQuery';
import { Input as AntInput } from 'antd';
import { FilterForm } from '../../shared/ui/FilterForm';
import { MultiSelect } from '../../shared/ui/MultiSelect';
import { useLedgerFilterDraft } from '../../shared/ui/ledgerFilters';

import { intelligenceTitles, Kind, Reference } from './intelligenceModel';
export function RecordFilters({
  kind,
  reference,
  loading,
}: {
  kind: Kind;
  reference: Reference;
  loading: boolean;
}) {
  const [params, setParams] = useCapabilityQuery(kind);
  const draft = useLedgerFilterDraft(params.toString());
  return (
    <FilterForm
      defaultVisibleCount={4}
      aria-label={intelligenceTitles[kind] + '筛选'}
      loading={loading}
      onSearch={() => setParams(draft.apply())}
      onReset={() => {
        draft.reset();
        setParams(withLedgerSize(params));
      }}
      items={[
        {
          type: 'custom',
          name: 'reviewer',
          label: '接口人',
          render: () => (
            <div>
              <AntInput
                aria-label="接口人"
                name="reviewer"
                maxLength={300}
                value={draft.text('reviewer')}
                onChange={(event) => draft.change('reviewer', event.target.value)}
              />
            </div>
          ),
        },
        ...(kind === 'wangwu'
          ? [
              {
                type: 'custom' as const,
                name: 'place',
                label: '部署地点',
                render: () => (
                  <div>
                    <AntInput
                      aria-label="部署地点"
                      name="place"
                      maxLength={300}
                      value={draft.text('place')}
                      onChange={(event) => draft.change('place', event.target.value)}
                    />
                  </div>
                ),
              },
              {
                type: 'custom' as const,
                name: 'progress',
                label: '部署进度',
                render: () => (
                  <div>
                    <MultiSelect
                      label="部署进度"
                      values={draft.values('progress')}
                      options={reference.options['部署进度'].map((label) => ({
                        value: label,
                        label,
                      }))}
                      onChange={(values) => draft.change('progress', values)}
                    />
                  </div>
                ),
              },
            ]
          : [
              {
                type: 'custom' as const,
                name: 'province',
                label: '省分',
                render: () => (
                  <div>
                    <MultiSelect
                      label="省分"
                      values={draft.values('provinceId')}
                      options={reference.provinces.map(({ id, name }) => ({
                        value: id,
                        label: name,
                      }))}
                      onChange={(values) => draft.change('provinceId', values)}
                    />
                  </div>
                ),
              },
            ]),
      ]}
    />
  );
}
