import { TruncatedText } from '../../shared/ui/TruncatedText';
import { Row } from './deviceListModel';
import { deviceFields } from './GewuDeviceDetails';
import { timestamp } from './intelligenceModel';
const value = (row: Row, field: string) =>
  ({
    统计月份: row.month,
    接口人: row.reviewerName,
    所属行业: row.industry,
    所属省分: row.provinceName,
    所属地市: row.cityName,
    客户名称: row.customerName,
    项目名称: row.projectName,
  })[field] ??
  row.fields[field] ??
  '—';
export const deviceColumns = [
  ...[
    '统计月份',
    '接口人',
    '所属省分',
    '所属地市',
    '客户名称',
    '项目名称',
    '所属行业',
    ...deviceFields,
  ].map((f) => ({
    id: f,
    label: f,
    width: ['项目名称', '客户名称', '物模型 TDL'].includes(f) ? 220 : 160,
    cell: (row: Row) => <TruncatedText twoLines text={value(row, f)} />,
  })),
  {
    id: 'updated-at',
    label: '更新时间',
    width: 170,
    className: 'tabular-nums',
    cell: (row: Row) => (
      <TruncatedText twoLines text={row.updatedAt ? timestamp(row.updatedAt) : '—'} />
    ),
  },
];
