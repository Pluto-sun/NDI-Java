import test from 'node:test';
import assert from 'node:assert/strict';
import { trendSeries } from '../src/features/revenue-cockpit/trendSeries.ts';
import { init } from '../src/shared/cockpit/echarts.ts';
test('计收正负值分别堆叠，净额跨零，未发生月份断线', () => {
  const series = trendSeries([
    {
      month: 1,
      occurred: true,
      money: { network: '-20', digital: '50', intelligent: '0', total: '30' },
    },
    {
      month: 2,
      occurred: true,
      money: { network: '-25', digital: '0', intelligent: '0', total: '-25' },
    },
    {
      month: 3,
      occurred: false,
      money: { network: '0', digital: '0', intelligent: '0', total: '0' },
    },
  ]);
  assert.deepEqual(
    series.map((s) => s.data),
    [
      [-20, -25, null],
      [50, 0, null],
      [0, 0, null],
      [30, -25, null],
    ],
  );
  const chart = init(null, undefined, { renderer: 'svg', ssr: true, width: 900, height: 400 });
  try {
    chart.setOption({
      animation: false,
      xAxis: { type: 'category', data: ['1月', '2月', '3月'] },
      yAxis: { type: 'value' },
      series,
    });
    const model = chart.getModel();
    const bar = model.getSeriesByIndex(0).getData();
    const positive = model.getSeriesByIndex(1).getData();

    const negativeLayout = bar.getItemLayout(0);
    const positiveLayout = positive.getItemLayout(0);
    assert.equal(negativeLayout.y, positiveLayout.y);
    assert.ok(negativeLayout.height > 0);
    assert.ok(positiveLayout.height < 0);
    assert.ok(chart.convertToPixel({ seriesIndex: 3 }, ['1月', 30])[1] < negativeLayout.y);
    assert.ok(chart.convertToPixel({ seriesIndex: 3 }, ['2月', -25])[1] > negativeLayout.y);
    assert.ok(chart.renderToSVGString().includes('1月'));
  } finally {
    chart.dispose();
  }
});
