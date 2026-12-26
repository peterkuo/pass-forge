// Crisp geometric forged-shield & keyhole icon for Pass Forge (pure Node PNG, zero external deps).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function sdRoundedRect(px, py, hw, hh, r) {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function shieldMask(nx, ny) {
  const top = ny < -0.05;
  if (top) return sdRoundedRect(nx, ny + 0.14, 0.44, 0.34, 0.12);
  const t = clamp((ny + 0.05) / 0.62, 0, 1);
  const halfW = 0.44 * (1 - Math.pow(t, 1.85));
  const dSide = Math.abs(nx) - halfW;
  const dBot = ny - 0.57;
  return Math.max(dSide, dBot);
}

function glyphAlpha(nx, ny) {
  const s = 0.02;
  const dOuter = shieldMask(nx, ny);
  const dInner = shieldMask(nx * 1.18, (ny - 0.01) * 1.15);
  const ring = Math.max(dOuter, -dInner);
  const ringA = 1 - smoothstep(-s, s, ring);

  const dCircle = Math.hypot(nx, ny + 0.06) - 0.115;
  const dStem = sdRoundedRect(nx, ny - 0.13, 0.048, 0.16, 0.028);
  const keyA = 1 - smoothstep(-s, s, Math.min(dCircle, dStem));

  return Math.max(ringA, keyA);
}

const bgR = 0x25, bgG = 0x4f, bgB = 0x43;
const fgR = 0xf4, fgG = 0xf2, fgB = 0xec;
const acR = 0x35, acG = 0x6b, acB = 0x5b;

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const rowOff = y * (n * 3 + 1);
    data[rowOff] = 0;
    for (let x = 0; x < n; x++) {
      const nx = ((x + 0.5) / n - 0.5) * 2;
      const ny = ((y + 0.5) / n - 0.5) * 2;
      const rad = clamp(1 - Math.hypot(nx, ny + 0.2) * 0.65, 0, 1);
      const r0 = lerp(bgR, acR, rad * 0.45);
      const g0 = lerp(bgG, acG, rad * 0.45);
      const b0 = lerp(bgB, acB, rad * 0.45);

      const a = glyphAlpha(nx, ny);
      const px = rowOff + 1 + x * 3;
      data[px] = Math.round(lerp(r0, fgR, a));
      data[px + 1] = Math.round(lerp(g0, fgG, a));
      data[px + 2] = Math.round(lerp(b0, fgB, a));
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${n}.png`, png);
}
console.log('Generated Pass Forge icons (180, 192, 512).');
