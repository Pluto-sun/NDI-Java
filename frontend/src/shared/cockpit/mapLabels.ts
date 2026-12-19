// Small coastal regions use the original callout directions. Resolve remaining
// collisions against ECharts' measured text boxes on every layout pass.
const callouts: Record<string, [number, number]> = {
  '110000': [26, -21],
  '120000': [34, 9],
  '310000': [29, 7],
  '810000': [26, 12],
  '820000': [-18, 16],
};
type Box = { x: number; y: number; width: number; height: number };
export function nationalLabels(codes: string[]) {
  const placed = new Map<number, Box>();
  return ({ dataIndex, labelRect }: { dataIndex?: number; labelRect: Box }) => {
    if (dataIndex === undefined) return {};
    if (placed.has(dataIndex)) placed.clear();
    const { x, y, width, height } = labelRect;
    const offsets = [callouts[codes[dataIndex]] ?? [0, 0]];
    for (let radius = 6; radius <= 60; radius += 6) {
      for (let i = 0; i < 16; i++)
        offsets.push([radius * Math.cos((i * Math.PI) / 8), radius * Math.sin((i * Math.PI) / 8)]);
    }
    const [dx, dy] =
      offsets.find(([dx, dy]) =>
        [...placed.values()].every(
          (b) =>
            x + dx + width + 4 < b.x ||
            b.x + b.width + 4 < x + dx ||
            y + dy + height + 5 < b.y ||
            b.y + b.height + 5 < y + dy,
        ),
      ) ?? offsets[0];
    placed.set(dataIndex, { x: x + dx, y: y + dy, width, height });
    return { dx, dy };
  };
}
