// Served only by Vite for browser assertions. Keep the application free of test globals.
import { getInstanceByDom, getMap } from 'echarts/core';
export function mapPoint(host: HTMLElement, coordinates: number[]) {
  const chart = getInstanceByDom(host);
  if (!chart) throw Error('地图尚未初始化');
  const pixel = chart.convertToPixel({ seriesIndex: 0 }, coordinates) as number[];
  const box = host.getBoundingClientRect();
  return { x: box.x + pixel[0], y: box.y + pixel[1] };
}
export function inspect(host: HTMLElement) {
  const chart = getInstanceByDom(host);
  if (!chart) throw Error('图表尚未初始化');
  const { series, dataZoom } = chart.getOption() as {
    series: {
      name: string;
      zoom: number;
      roam?: boolean;
      center: number[];
      map?: string;
      data: unknown[];
    }[];
    dataZoom?: { type: string }[];
  };
  const first = series[0];
  return {
    zoom: first?.zoom ?? 1,
    roam: first?.roam,
    center: first?.center ?? null,
    names: series.map((s) => s.name),
    data: first?.data,
    geo: first?.map ? getMap(first.map)?.geoJSON : undefined,
    zoomTypes: dataZoom?.map((d) => d.type),
  };
}
