interface MapShape {
  adcode: string;
  path: string;
  name: string;
  labelX: number;
  labelY: number;
}

type Point = [number, number];
type Ring = Point[];

function rings(geometry: { type?: string; coordinates?: unknown } | undefined): Ring[] {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  const polygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  return polygons.flatMap((polygon) => {
    if (!Array.isArray(polygon)) return [];
    return polygon.flatMap((ring) => {
      if (!Array.isArray(ring)) return [];
      const points = ring.filter(
        (point): point is Point =>
          Array.isArray(point) &&
          point.length >= 2 &&
          typeof point[0] === 'number' &&
          typeof point[1] === 'number' &&
          Number.isFinite(point[0]) &&
          Number.isFinite(point[1]),
      );
      return points.length >= 3 ? [points] : [];
    });
  });
}

export const NON_INTERACTIVE_ADCODES = new Set(['710000', '810000', '820000']);

/** 主图保留全部省级区划（含港澳台），南海诸岛九段线及海南离岛拆至插图。 */
export function chinaMapBoundaries(input: unknown): { main: MapShape[]; islands: MapShape[] } {
  if (
    !input ||
    typeof input !== 'object' ||
    !('features' in input) ||
    !Array.isArray((input as { features?: unknown }).features)
  ) {
    return { main: [], islands: [] };
  }
  type RawFeature = {
    type?: string;
    properties?: { adcode?: number | string; name?: string; center?: Point; centroid?: Point };
    geometry?: { type?: string; coordinates?: unknown };
  };
  const features = (input as { features: RawFeature[] }).features;
  const main: RawFeature[] = [];
  const islands: RawFeature[] = [];
  for (const feature of features) {
    if (!feature?.geometry || !feature.properties) continue;
    const adcode = String(feature.properties.adcode ?? '');
    if (feature.properties.name?.includes('南海诸岛') || !/^\d{6}$/.test(adcode)) {
      islands.push(feature);
      continue;
    }
    if (adcode === '460000' && feature.geometry.type === 'MultiPolygon') {
      const polygons = feature.geometry.coordinates as Point[][][];
      const onshore = polygons.filter((p) => p[0]?.some((point) => point[1] >= 18));
      const offshore = polygons.filter((p) => p[0]?.every((point) => point[1] < 18));
      main.push({ ...feature, geometry: { type: 'MultiPolygon', coordinates: onshore } });
      if (offshore.length) {
        islands.push({ ...feature, geometry: { type: 'MultiPolygon', coordinates: offshore } });
      }
    } else {
      main.push(feature);
    }
  }
  return {
    main: mapShapes({ features: main }),
    islands: mapShapes({ features: islands }),
  };
}

/** 只计算 SVG 投影，区域数值仍来自受权限约束的业务接口。 */
export function mapShapes(geoJson: unknown, mainland = false): MapShape[] {
  if (!geoJson || typeof geoJson !== 'object' || !('features' in geoJson)) return [];
  const raw = (geoJson as { features?: unknown }).features;
  if (!Array.isArray(raw)) return [];
  const ringArea = (ring: Ring) =>
    Math.abs(
      ring.reduce((total, [x, y], i) => {
        const [nextX, nextY] = ring[(i + 1) % ring.length];
        return total + x * nextY - y * nextX;
      }, 0),
    );
  const features = raw
    .map((feature) => {
      const properties = feature?.properties as
        { adcode?: string | number; name?: string; center?: Point; centroid?: Point } | undefined;
      return {
        adcode: String(properties?.adcode ?? ''),
        name: String(properties?.name ?? ''),
        center: properties?.centroid ?? properties?.center,
        rings: rings(feature?.geometry),
      };
    })
    .filter(
      (feature) =>
        !mainland ||
        (/^\d{6}$/.test(feature.adcode) &&
          !['710000', '810000', '820000'].includes(feature.adcode) &&
          !feature.name.includes('南海诸岛')),
    )
    .map((feature) =>
      mainland && feature.adcode === '460000' && feature.rings.length
        ? { ...feature, rings: [[...feature.rings].sort((a, b) => ringArea(b) - ringArea(a))[0]] }
        : feature,
    );
  const points = features.flatMap((feature) => feature.rings.flat());
  if (!points.length) return [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const scale = Math.min(640 / Math.max(0.001, maxX - minX), 400 / Math.max(0.001, maxY - minY));
  const offsetX = (680 - (maxX - minX) * scale) / 2;
  const offsetY = (440 - (maxY - minY) * scale) / 2;
  const pointText = ([x, y]: Point) =>
    `${(offsetX + (x - minX) * scale).toFixed(1)},${(offsetY + (maxY - y) * scale).toFixed(1)}`;
  return features
    .filter((feature) => feature.adcode && feature.rings.length)
    .map((feature) => ({
      adcode: feature.adcode,
      name: feature.name,
      labelX: feature.center ? offsetX + (feature.center[0] - minX) * scale : 0,
      labelY: feature.center ? offsetY + (maxY - feature.center[1]) * scale : 0,
      path: feature.rings.map((ring) => `M${ring.map(pointText).join('L')}Z`).join(''),
    }));
}
