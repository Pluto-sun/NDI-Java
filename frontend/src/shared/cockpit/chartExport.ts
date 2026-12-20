import { getInstanceByDom, init, type ECharts } from './echarts';

/** Screen charts stay SVG; the temporary canvas renders a real high resolution PNG. */
export function chartPng(
  chart: ECharts,
  dark: boolean,
  create = (width: number, height: number) =>
    init(document.createElement('div'), undefined, { renderer: 'canvas', width, height }),
): string {
  const canvas = create(chart.getWidth(), chart.getHeight());
  try {
    canvas.setOption({
      ...chart.getOption(),
      animation: false,
      backgroundColor: dark ? '#091A3A' : '#FFFFFF',
    });
    return canvas.getDataURL({
      type: 'png',
      pixelRatio: 3,
      backgroundColor: dark ? '#091A3A' : '#FFFFFF',
    });
  } finally {
    canvas.dispose();
  }
}
export function panelCharts(panel: HTMLElement): ECharts[] {
  return Array.from(panel.querySelectorAll('div'))
    .map((node) => getInstanceByDom(node))
    .filter((chart): chart is ECharts => !!chart && !chart.isDisposed());
}
