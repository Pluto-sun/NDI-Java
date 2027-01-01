import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { build, frontendRoot } from './support/unitBuild.mts';

test('计收与排产省分图保留负值、零线下柱高和焦点读数', async () => {
  const result = await build({
    stdin: {
      resolveDir: frontendRoot,
      loader: 'tsx',
      contents: `
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { init } from './src/shared/cockpit/echarts';
import { CategoryChart } from './src/shared/cockpit/Chart';
import { NationalRevenueBarChart } from './src/features/revenue-cockpit/NationalRevenueBarChart';
import { ProvinceComboChart } from './src/features/scheduling-cockpit/ProvinceComboChart';

function Probe({ scheduling }) {
  const combo = ProvinceComboChart({ provinces: [
    {name:'广东省', province:true, total:{planned:'10000', recognized:'-2000', rate:'-20'}}
  ]});
  const element = scheduling ? combo.type(combo.props) : NationalRevenueBarChart({
    data:{year:2026, nationalProvinces:[{name:'广东省', geographic:true, adcode:'440000',products:{net5g:'-20',gewu:'0',bigData:'0',wangwu:'0'},total:{total:'-20'}}]}
  });
  assert.equal(element.type, CategoryChart);
  assert.equal(element.props.onSelect,undefined,'未获台账权限时不能下钻');
  if(!scheduling){
    const index=element.props.items.findIndex(item=>item.name==='广东省');
    const tooltip=element.props.option.tooltip.formatter([{dataIndex:index}]);
    for(const label of ['5G工业专网','格物','工业大数据','万悟','合计','-20.00 万元'])assert.ok(tooltip.includes(label));
  }
  const tree = CategoryChart(element.props);
  const [plot, controls] = tree.props.children;
  const [buttons, live] = controls.props.children;
  if (!live.props.children) {
    buttons.find(b => b.props.children === '广东省').props.onFocus();
    return null;
  }
  const chart = init(null, null, {renderer:'svg', ssr:true, width:1200, height:400});
  try {
    chart.setOption({...plot.props.option, animation:false});
    const data = chart.getModel().getSeriesByIndex(scheduling ? 1 : 0).getData();
    const index = data.indexOfName('广东');
    assert.equal(data.get('y', index), scheduling ? -2000 : -20);
    const {height, y} = data.getItemGraphicEl(index).shape;
    assert.ok(Math.abs(height) > 0);
    assert.ok(Math.max(y, y + height) > chart.convertToPixel({yAxisIndex:0}, 0));
  } finally {
    chart.dispose();
  }
  return tree;
}
for (const scheduling of [false, true]) {
  const html = renderToStaticMarkup(<MemoryRouter><Probe scheduling={scheduling}/></MemoryRouter>);
  assert.match(html, scheduling ? /aria-live="polite">广东省 · .*计收 -2,000[.]00 万元/ :
    /aria-live="polite">广东省 · -20[.]00 万元</);
}
`,
    },
    bundle: true,
    write: false,
    platform: 'node',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
  });
  execFileSync(process.execPath, [], { cwd: frontendRoot, input: result.outputFiles[0].text });
});
