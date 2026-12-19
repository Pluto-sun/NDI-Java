import { schedulingRows } from '../../shared/cockpit/provinces';
import type { OverviewProvince } from './overview';
import { CockpitChart } from './CockpitChart';
export function ProvinceComboChart({ provinces }: { provinces: OverviewProvince[] }) {
  return <CockpitChart rows={schedulingRows(provinces)} />;
}
