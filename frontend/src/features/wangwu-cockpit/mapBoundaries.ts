import { mapShapes } from '../../shared/cockpit/mapGeometry';

type Point = [number, number];
type Polygon = Point[][];
interface Feature {
  type: string;
  properties: { adcode?: number | string; name?: string; center?: Point; centroid?: Point };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Polygon | Polygon[] };
}
/** 主图保留全部省级区划，海南离岛在南海插图中按原始边界展示。 */
export function wangwuBoundaries(input: unknown) {
  if (
    !input ||
    typeof input !== 'object' ||
    !('features' in input) ||
    !Array.isArray(input.features)
  )
    return { main: [], islands: [] };
  const features = input.features as Feature[];
  const main: Feature[] = [];
  const islands: Feature[] = [];
  for (const feature of features) {
    if (!feature?.geometry || !feature.properties) continue;
    if (
      feature.properties.name?.includes('南海诸岛') ||
      !/^\d{6}$/.test(String(feature.properties.adcode))
    ) {
      islands.push(feature);
      continue;
    }
    if (
      String(feature.properties.adcode) === '460000' &&
      feature.geometry.type === 'MultiPolygon'
    ) {
      const polygons = feature.geometry.coordinates as Polygon[];
      const onshore = polygons.filter((p) => p[0]?.some((point) => point[1] >= 18));
      const offshore = polygons.filter((p) => p[0]?.every((point) => point[1] < 18));
      main.push({ ...feature, geometry: { type: 'MultiPolygon', coordinates: onshore } });
      if (offshore.length)
        islands.push({ ...feature, geometry: { type: 'MultiPolygon', coordinates: offshore } });
    } else main.push(feature);
  }
  return { main: mapShapes({ features: main }), islands: mapShapes({ features: islands }) };
}
