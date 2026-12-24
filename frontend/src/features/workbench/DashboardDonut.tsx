import { formatWan } from '../../shared/cockpit/moneyFormat';
import { amount as count } from '../../shared/ui/format';
import { percent } from './dashboardApi';
import { Chart } from '../../shared/cockpit/Chart';
import { DARK_TOOLTIP_STYLE } from '../../shared/cockpit/CockpitShell';

const DONUT_COLORS = ['#00E5FF', '#38BDF8', '#A78BFA', '#2DD4BF', '#F59E0B'];

export function DashboardDonut({
  items,
  label,
  total,
  unit,
}: {
  items: { label: string; value: number }[];
  label: string;
  total: number;
  unit: string;
}) {
  const amount = unit === '万元' ? formatWan : count;
  const sum = items.reduce((value, item) => value + item.value, 0);
  const totalText = amount(total);
  const valFontSize = totalText.length >= 9 ? 16 : totalText.length >= 7 ? 18 : 21;

  return (
    <div
      data-testid="dashboard-donut"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 6,
        flex: '1 1 auto',
        minHeight: 0,
      }}
    >
      <div className="ndi-ck-donut-stage">
        <Chart
          height="100%"
          label={label}
          option={{
            color: DONUT_COLORS,
            tooltip: {
              trigger: 'item',
              confine: true,
              ...DARK_TOOLTIP_STYLE,
              formatter: (p) => {
                const item = Array.isArray(p) ? p[0] : p;
                const val =
                  typeof item.value === 'number' ? amount(item.value) : String(item.value);
                return `<div style="font-weight:600;color:#00E5FF">${item.name}</div><div>${val} ${unit} (${item.percent ?? 0}%)</div>`;
              },
            },
            series: [
              {
                type: 'pie',
                radius: ['62%', '88%'],
                center: ['50%', '50%'],
                label: { show: false },
                labelLine: { show: false },
                itemStyle: { borderColor: '#081836', borderWidth: 2, borderRadius: 3 },
                emphasis: { scale: true, scaleSize: 4 },
                data: items.map((i) => ({ name: i.label, value: i.value })),
              },
            ],
          }}
        />
        <div className="ndi-ck-donut-center" title={`${label}：${totalText} ${unit}`}>
          <strong className="ndi-ck-donut-center-val ndi-ck-num" style={{ fontSize: valFontSize }}>
            {totalText}
          </strong>
          <span className="ndi-ck-donut-center-sub">
            {label}（{unit}）
          </span>
        </div>
      </div>

      <div className="ndi-ck-donut-legend">
        {items.map((i, idx) => (
          <div
            key={i.label}
            className="ndi-ck-donut-pill ndi-ck-num"
            title={`${i.label}：${amount(i.value)} ${unit} (${percent(i.value, sum)})`}
          >
            <span className="ndi-ck-donut-pill-name">
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: DONUT_COLORS[idx % DONUT_COLORS.length],
                  boxShadow: `0 0 6px ${DONUT_COLORS[idx % DONUT_COLORS.length]}`,
                  flex: '0 0 6px',
                }}
              />
              {i.label}
            </span>
            <span className="ndi-ck-donut-pill-right">
              <span className="ndi-ck-donut-pill-val">
                {amount(i.value)}
                {unit}
              </span>
              <span className="ndi-ck-donut-pill-pct">{percent(i.value, sum)}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
