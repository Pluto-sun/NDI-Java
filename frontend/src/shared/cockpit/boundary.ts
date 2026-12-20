import { NON_INTERACTIVE_ADCODES } from './mapGeometry.ts';
export function canDrill(code: string) {
  return /^\d{6}$/.test(code) && !NON_INTERACTIVE_ADCODES.has(code);
}
export type Boundary = {
  type: 'FeatureCollection';
  features: {
    properties: { name: string; adcode: number | string };
    geometry: { type: string; coordinates: unknown[] };
  }[];
};
export function parseBoundary(source: string): Boundary {
  const data = JSON.parse(source);
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features) || !data.features.length)
    throw Error('地图边界数据为空');
  return data;
}
export function latestBoundary(load: (code: string) => Promise<Blob>) {
  let generation = 0;
  return async (
    code: string,
    success: (data: Boundary) => void,
    failure: (error: unknown) => void,
  ) => {
    const current = ++generation;
    try {
      const boundary = parseBoundary(await (await load(code)).text());
      if (current === generation) success(boundary);
    } catch (error) {
      if (current === generation) failure(error);
    }
  };
}
