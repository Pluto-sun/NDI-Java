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
import { SVGRenderer, CanvasRenderer } from 'echarts/renderers';

use([
  SVGRenderer,
  CanvasRenderer,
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
export { init, registerMap, getInstanceByDom } from 'echarts/core';
export type { ECharts, EChartsOption } from 'echarts';
