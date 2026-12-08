import fs from "fs";
import path from "path";
import zlib from "zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return Math.hypot(px - cx, py - cy);
}

function roundedRectSdf(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function blendOver(dst, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  const inv = 1 - alpha;
  return [
    dst[0] * inv + r * alpha,
    dst[1] * inv + g * alpha,
    dst[2] * inv + b * alpha,
    Math.min(1, dst[3] + alpha * (1 - dst[3])),
  ];
}

function renderMetisIcon(size, { maskable = false, opaque = true } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  // Maskable icons keep all key art inside the central ~72% safe zone (14% margin each side)
  const scale = maskable ? 0.72 : 0.92;
  const bgColor = [11, 13, 16]; // #0B0D10
  const fgColor = [242, 243, 245]; // #F2F3F5
  const goldColor = [229, 169, 59]; // #E5A93B

  // 2x2 supersampling for crisp anti-aliased strokes
  const offsets = [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (const [ox, oy] of offsets) {
        // Normalized 0..1 coordinates
        const nx = (x + 0.5 + ox) / size;
        const ny = (y + 0.5 + oy) / size;

        // Background
        let pixel = [0, 0, 0, 0];
        if (opaque || maskable) {
          // Subtle radial ambient glow from top center
          const glow = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.3) * 1.45) * 14;
          pixel = [
            Math.min(255, bgColor[0] + glow),
            Math.min(255, bgColor[1] + glow * 0.9),
            Math.min(255, bgColor[2] + glow * 0.7),
            1,
          ];
        } else {
          const outer = roundedRectSdf(nx, ny, 0.5, 0.5, 0.48, 0.48, 0.2);
          if (outer <= 0) {
            pixel = [bgColor[0], bgColor[1], bgColor[2], 1];
          }
        }

        // Map into 32x32 MetisMark coordinate space centered at (16, 16)
        const mx = 16 + ((nx - 0.5) / scale) * 32;
        const my = 16 + ((ny - 0.5) / scale) * 32;

        // Outer subtle frame rounded rect (x=2..30, y=2..30, rx=7, strokeWidth=1.5)
        const frameDist = Math.abs(roundedRectSdf(mx, my, 16, 16, 14, 14, 7));
        if (frameDist < 0.75) {
          pixel = blendOver(pixel, fgColor[0], fgColor[1], fgColor[2], 0.22);
        }

        // M path: (8.5, 22.5) -> (8.5, 10.5) -> (16, 17.5) -> (23.5, 10.5) -> (23.5, 22.5)
        const d1 = distToSegment(mx, my, 8.5, 22.5, 8.5, 10.5);
        const d2 = distToSegment(mx, my, 8.5, 10.5, 16, 17.5);
        const d3 = distToSegment(mx, my, 16, 17.5, 23.5, 10.5);
        const d4 = distToSegment(mx, my, 23.5, 10.5, 23.5, 22.5);
        const mDist = Math.min(d1, d2, d3, d4);
        if (mDist < 1.12) {
          pixel = blendOver(pixel, fgColor[0], fgColor[1], fgColor[2], 1);
        }

        // Amber gold dot at (16, 9.5), r=2.05
        const dotDist = Math.hypot(mx - 16, my - 9.5);
        if (dotDist < 2.1) {
          pixel = blendOver(pixel, goldColor[0], goldColor[1], goldColor[2], 1);
        }

        accR += pixel[0];
        accG += pixel[1];
        accB += pixel[2];
        accA += pixel[3];
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(accR / 4);
      rgba[idx + 1] = Math.round(accG / 4);
      rgba[idx + 2] = Math.round(accB / 4);
      rgba[idx + 3] = Math.round((accA / 4) * 255);
    }
  }

  return encodePng(size, size, rgba);
}

const publicDir = path.resolve(process.cwd(), "public");
fs.mkdirSync(publicDir, { recursive: true });

const targets = [
  { file: "pwa-192x192.png", size: 192, maskable: false, opaque: true },
  { file: "pwa-512x512.png", size: 512, maskable: false, opaque: true },
  { file: "pwa-maskable-512x512.png", size: 512, maskable: true, opaque: true },
  { file: "apple-touch-icon.png", size: 180, maskable: false, opaque: true },
];

for (const t of targets) {
  const png = renderMetisIcon(t.size, { maskable: t.maskable, opaque: t.opaque });
  fs.writeFileSync(path.join(publicDir, t.file), png);
  console.log(`Generated public/${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}

// If Capacitor Android project already exists, also populate Android mipmap launcher icons
const androidResDir = path.resolve(process.cwd(), "android/app/src/main/res");
if (fs.existsSync(androidResDir)) {
  const densities = [
    { dir: "mipmap-mdpi", size: 48, fgSize: 108 },
    { dir: "mipmap-hdpi", size: 72, fgSize: 162 },
    { dir: "mipmap-xhdpi", size: 96, fgSize: 216 },
    { dir: "mipmap-xxhdpi", size: 144, fgSize: 324 },
    { dir: "mipmap-xxxhdpi", size: 192, fgSize: 432 },
  ];
  for (const d of densities) {
    const outDir = path.join(androidResDir, d.dir);
    if (!fs.existsSync(outDir)) continue;
    const launcher = renderMetisIcon(d.size, { maskable: false, opaque: true });
    const round = renderMetisIcon(d.size, { maskable: true, opaque: true });
    const fg = renderMetisIcon(d.fgSize, { maskable: true, opaque: true });
    fs.writeFileSync(path.join(outDir, "ic_launcher.png"), launcher);
    fs.writeFileSync(path.join(outDir, "ic_launcher_round.png"), round);
    fs.writeFileSync(path.join(outDir, "ic_launcher_foreground.png"), fg);
    console.log(`Updated Android icons in ${d.dir}`);
  }
}
