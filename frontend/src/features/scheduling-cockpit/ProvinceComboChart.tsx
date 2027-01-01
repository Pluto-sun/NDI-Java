import { schedulingRows } from '../../shared/cockpit/provinces';
import type { OverviewProvince } from './overview';
import { CockpitChart } from './CockpitChart';
export function ProvinceComboChart({
  provinces,
  selectedProvince,
}: {
  provinces: OverviewProvince[];
  selectedProvince: string;
}) {
  return (
    <CockpitChart
      rows={schedulingRows(provinces).filter(
        (row) => !selectedProvince || row.name === selectedProvince,
      )}
    />
  );
}
