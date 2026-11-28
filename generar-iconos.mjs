import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const crcT = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, cr]);
};

function png(size, color) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = color(x, y, size);
      const o = y * stride + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))
  ]);
}

const GOLD = [227, 192, 127], WINE1 = [138, 47, 82], WINE2 = [94, 27, 54];
const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));

const heart = (hx, hy) => Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * Math.pow(hy, 3) <= 0;

const icon = (s) => (x, y, size) => {
  const bg = mix(WINE1, WINE2, (x + y) / (2 * size));
  let hit = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const u = ((x + (i + 0.5) / 3) / size) * 2 - 1;
    const v = -(((y + (j + 0.5) / 3) / size) * 2 - 1);
    if (heart((u / s) * 1.25, (v / s) * 1.25 + 0.14)) hit++;
  }
  return mix(bg, GOLD, hit / 9);
};

mkdirSync("public", { recursive: true });
writeFileSync("public/icon-192.png", png(192, icon(0.7)));
writeFileSync("public/icon-512.png", png(512, icon(0.7)));
writeFileSync("public/icon-maskable-512.png", png(512, icon(0.52)));
writeFileSync("public/apple-touch-icon.png", png(180, icon(0.7)));
console.log("Listo: iconos creados en la carpeta public");