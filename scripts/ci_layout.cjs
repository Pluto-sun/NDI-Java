// Repaint only coarse full-span dividers. No text, local shapes, colors,
// metadata or source pixels ever go to the output encoder.
const { PNG } = require('../frontend/node_modules/playwright-core/lib/utilsBundle.js');
const input = require('node:fs').readFileSync(0);
if (input.readUInt32BE(16) > 4096 || input.readUInt32BE(20) > 4096) process.exit(1);
const { width, height, data } = PNG.sync.read(input, { checkCRC: true });
if (width < 320 || height < 240) process.exit(1);
const layout = new PNG({ width, height });
layout.data.fill(255);
let count = 0;
function dividers(length, span, stride, cross) {
  const lines = new Set();
  for (let i = 1; i < length; i++) {
    let run = 0;
    for (let j = 0; j < span; j++) {
      const p = 4 * (stride * i + cross * j);
      const q = p - 4 * stride;
      run = Math.abs(data[p] - data[q]) >= 10 ? run + 1 : 0;
      if (run >= span * 0.5) {
        lines.add(Math.round(i / 32) * 32);
        break;
      }
    }
  }
  for (const i of lines) {
    if (!i || i >= length) continue;
    count++;
    for (let j = 0; j < span; j++) {
      const p = 4 * (stride * i + cross * j);
      layout.data.fill(90, p, p + 3);
    }
  }
}
dividers(height, width, width, 1);
dividers(width, height, 1, width);
if (!count) process.exit(1);
process.stdout.write(PNG.sync.write(layout));
