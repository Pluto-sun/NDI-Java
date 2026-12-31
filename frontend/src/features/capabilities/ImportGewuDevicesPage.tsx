import { useCallback } from 'react';
import { requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { Reference, root } from './deviceListModel';
export function ImportGewuDevicesPage() {
  const load = useCallback(
      (signal: AbortSignal) =>
        requestAt<Reference>(root, '/reference-data?purpose=import', { signal }),
      [],
    ),
    reference = useLiveQuery(load, '设备字典加载失败');
  if (reference.error) return <Feedback tone="error">{reference.error}</Feedback>;
  if (!reference.data) return <Loading />;
  return (
    <ImportWizardPage
      config={{
        api: tabularImportApi(root),
        templateKey: 'GEWU_DEVICES',
        title: '已部署格物项目明细',
        province: {
          field: '所属省分',
          names: reference.data.provinces.map(({ name }) => name),
          cityField: '所属地市',
        },
        backTo: '/capability/gewu-devices',
        amountFields: [],
        multilineFields: ['物模型 TDL', '主要工艺'],
        rowFieldGroups: [
          {
            title: '归属项目',
            fields: [
              '统计月份',
              '接口人',
              '所属省分',
              '所属地市',
              '客户名称',
              '项目名称',
              '所属行业',
            ],
          },
          {
            title: '设备接入信息',
            fields: [
              '接入设备名称',
              '当月新增接入设备数量',
              '设备厂商名称',
              '设备是否可直接连网',
              '设备连网方式',
              '接入协议（平台侧）',
              '接入协议（设备侧）',
              '协议插件',
              '日均数据采集量（条）',
            ],
          },
          {
            title: '物模型与工艺场景',
            fields: [
              '使用物模型名称',
              '所属工厂',
              '所属车间',
              '所属产线',
              '主要工艺',
              '物模型 TDL',
            ],
          },
        ],
        rowTitleFields: ['项目名称', '接入设备名称'],
        rowLocationFields: ['所属省分', '所属地市'],
        noDuplicateMessage: '设备明细不做业务判重，重复导入将新增明细。',
        uploadHint:
          '统计月份为 YYYY-MM；按项目名称匹配已有项目，未命中时自动建档。同名项目须与已有项目的省分、地市、客户名称一致且在导入权限范围内。只导入文字与设备字段，不读取图片、链接及附件。重复导入将新增明细。',
        previewHint: '确认后新增所选设备明细，其他行放弃。',
        fieldOptions: (f, v) =>
          f === '设备是否可直接连网'
            ? ['是', '否']
            : f === '所属省分'
              ? reference.data!.provinces.map((p) => p.name)
              : f === '所属地市'
                ? reference
                    .data!.cities.filter(
                      (c) =>
                        reference.data!.provinces.find((p) => p.name === v['所属省分'])?.id ===
                        c.provinceId,
                    )
                    .map((c) => c.name)
                : undefined,
      }}
    />
  );
}
