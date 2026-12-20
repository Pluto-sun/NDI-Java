import { use } from 'echarts/core';
import { BarChart, LineChart, MapChart, PieChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  TooltipComponent,
  GeoComponent,
  LegendComponent,
  VisualMapComponent,
} from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { SVGRenderer } from 'echarts/renderers';

use([
  SVGRenderer,
  BarChart,
  LineChart,
  MapChart,
  PieChart,
  GridComponent,
  DataZoomComponent,
  TooltipComponent,
  GeoComponent,
  LegendComponent,
  VisualMapComponent,
  LabelLayout,
]);
export { init, registerMap } from 'echarts/core';
export type { ECharts, EChartsOption } from 'echarts';
