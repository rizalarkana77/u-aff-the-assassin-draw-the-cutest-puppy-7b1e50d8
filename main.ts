// Draw the Cutest Puppy — make.fun entry
// u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8
//
// A golden puppy sitting in a flower meadow, drawn entirely with code:
// soft shaded ellipses, a parametric heart tag, seeded sparkles and
// flowers. The picture is rendered at 2x and box-downsampled for smooth
// edges, then encoded with a hand-written PNG encoder (node:zlib only).
// No network, no assets, no randomness outside a fixed-seed PRNG, so
// every run writes byte-identical output to $MAKEFUN_OUTPUT_DIR/entry.png
// (falling back to /output/entry.png, the path named in the rules).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- canvas

const W = 1024;
const H = 1024;
const SS = 2; // supersample factor
const SW = W * SS;
const SH = H * SS;
const MAX_BYTES = 1024 * 1024; // 1 MiB competition ceiling

// Float RGBA framebuffer at supersampled resolution; alpha stays opaque.
const fb = new Float32Array(SW * SH * 4);

type RGB = readonly [number, number, number];

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(c1: RGB, c2: RGB, t: number): RGB {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Deterministic PRNG (mulberry32) so sparkles/flowers never move.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(0xc0ffee);

// ------------------------------------------------------------- primitives

function blendPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH || a <= 0) return;
  const i = (y * SW + x) * 4;
  const ia = 1 - a;
  fb[i] = c[0] * a + fb[i] * ia;
  fb[i + 1] = c[1] * a + fb[i + 1] * ia;
  fb[i + 2] = c[2] * a + fb[i + 2] * ia;
  fb[i + 3] = 255;
}

// Filled ellipse in final-image coordinates. `rot` is radians, clockwise
// positive in screen space. When `inner` is given the fill is a radial
// shade from `inner` (centre) to `color` (rim).
function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: RGB,
  alpha = 1,
  rot = 0,
  inner?: RGB,
): void {
  const scx = cx * SS;
  const scy = cy * SS;
  const srx = rx * SS;
  const sry = ry * SS;
  const reach = Math.max(srx, sry) + 1;
  const x0 = Math.max(0, Math.floor(scx - reach));
  const x1 = Math.min(SW - 1, Math.ceil(scx + reach));
  const y0 = Math.max(0, Math.floor(scy - reach));
  const y1 = Math.min(SH - 1, Math.ceil(scy + reach));
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - scx;
      const dy = y - scy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const d = (lx / srx) * (lx / srx) + (ly / sry) * (ly / sry);
      if (d <= 1) {
        const c = inner ? lerpColor(inner, color, Math.pow(d, 0.65)) : color;
        blendPx(x, y, c, alpha);
      }
    }
  }
}

function circle(cx: number, cy: number, r: number, color: RGB, alpha = 1, inner?: RGB): void {
  ellipse(cx, cy, r, r, color, alpha, 0, inner);
}

// Filled polygon (even-odd), final-image coordinates.
function polygon(points: ReadonlyArray<readonly [number, number]>, color: RGB, alpha = 1): void {
  const pts = points.map(([x, y]) => [x * SS, y * SS] as const);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(SW - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(SH - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
      if (inside) blendPx(x, y, color, alpha);
    }
  }
}

// Thick polyline: stamps circles along each segment.
function polyline(
  points: ReadonlyArray<readonly [number, number]>,
  width: number,
  color: RGB,
  alpha = 1,
): void {
  for (let s = 0; s < points.length - 1; s++) {
    const [ax, ay] = points[s];
    const [bx, by] = points[s + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * SS));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      circle(lerp(ax, bx, t), lerp(ay, by, t), width / 2, color, alpha);
    }
  }
}

// Quadratic bezier sampled into polyline points.
function quad(
  p0: readonly [number, number],
  p1: readonly [number, number],
  p2: readonly [number, number],
  n = 24,
): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// Parametric heart outline, centred at (cx, cy), `size` ~ half-width.
function heart(cx: number, cy: number, size: number, color: RGB, alpha = 1): void {
  const pts: Array<readonly [number, number]> = [];
  const k = size / 16;
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y =
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([cx + x * k, cy - y * k]);
  }
  polygon(pts, color, alpha);
}

// Four-point sparkle star.
function sparkle(cx: number, cy: number, r: number, color: RGB, alpha = 1): void {
  const w = r * 0.22;
  polygon(
    [
      [cx, cy - r],
      [cx + w, cy - w],
      [cx + r, cy],
      [cx + w, cy + w],
      [cx, cy + r],
      [cx - w, cy + w],
      [cx - r, cy],
      [cx - w, cy - w],
    ],
    color,
    alpha,
  );
}

// Simple five-petal flower.
function flower(cx: number, cy: number, r: number, petal: RGB, centre: RGB, alpha = 1): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    circle(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.55, petal, alpha);
  }
  circle(cx, cy, r * 0.42, centre, alpha);
}

// Tuft of grass: a few tapered blades leaning both ways.
function grassTuft(x: number, y: number, h: number, color: RGB): void {
  for (let i = -2; i <= 2; i++) {
    const lean = i * h * 0.16;
    polygon(
      [
        [x + i * 5 - 3, y],
        [x + i * 5 + 3, y],
        [x + i * 5 + lean, y - h],
      ],
      color,
      0.9,
    );
  }
}

// ---------------------------------------------------------------- palette

const SKY_TOP = hex("#fff6e3");
const SKY_MID = hex("#ffe9ee");
const SKY_LOW = hex("#ffd9c4");
const HILL = hex("#cdeac0");
const GRASS_TOP = hex("#aede8f");
const GRASS_LOW = hex("#86c46c");
const GRASS_DARK = hex("#6fae57");
const FUR = hex("#efb26a");
const FUR_LIGHT = hex("#f9d79a");
const FUR_BODY = hex("#e8a85c");
const FUR_BODY_LIGHT = hex("#f7cd8b");
const EAR = hex("#c67a3a");
const EAR_LIGHT = hex("#e09a52");
const INNER_EAR = hex("#f4b183");
const MUZZLE = hex("#fff3d9");
const BELLY = hex("#fdebc4");
const NOSE = hex("#43302b");
const EYE_DARK = hex("#3b2314");
const IRIS = hex("#6b3f22");
const PUPIL = hex("#140b06");
const LID = hex("#8a5a30");
const BROW = hex("#c98a4b");
const MOUTH = hex("#7a4a2b");
const TONGUE = hex("#ff93a8");
const TONGUE_LINE = hex("#e86a82");
const BLUSH = hex("#ffa8b8");
const COLLAR = hex("#e85d5d");
const COLLAR_DARK = hex("#d14949");
const GOLD = hex("#ffc93c");
const WHITE = hex("#ffffff");
const BLACK = hex("#000000");

// ------------------------------------------------------------------ scene

function drawBackground(): void {
  // Sky: three-stop vertical gradient.
  for (let y = 0; y < SH; y++) {
    const t = y / SH;
    const c = t < 0.55 ? lerpColor(SKY_TOP, SKY_MID, t / 0.55) : lerpColor(SKY_MID, SKY_LOW, (t - 0.55) / 0.45);
    for (let x = 0; x < SW; x++) {
      const i = (y * SW + x) * 4;
      fb[i] = c[0];
      fb[i + 1] = c[1];
      fb[i + 2] = c[2];
      fb[i + 3] = 255;
    }
  }
  // Sun glow, top right: layered falloff so the rim melts into the sky.
  for (let i = 5; i >= 1; i--) {
    ellipse(880, 110, 60 + i * 34, 60 + i * 34, hex("#fff3c4"), 0.1);
  }
  ellipse(880, 110, 92, 92, hex("#fff7cf"), 0.5);
  // Clouds: overlapping soft ellipses.
  for (const [cx, cy, s] of [
    [170, 120, 1],
    [830, 86, 0.7],
    [640, 150, 0.55],
  ] as const) {
    ellipse(cx, cy, 95 * s, 34 * s, WHITE, 0.85);
    ellipse(cx - 55 * s, cy + 8 * s, 60 * s, 26 * s, WHITE, 0.85);
    ellipse(cx + 58 * s, cy + 6 * s, 66 * s, 28 * s, WHITE, 0.85);
    ellipse(cx + 5 * s, cy - 18 * s, 58 * s, 30 * s, WHITE, 0.85);
  }
  // Distant hills, then the meadow.
  ellipse(180, 830, 520, 210, HILL, 0.8);
  ellipse(860, 850, 540, 220, HILL, 0.8);
  ellipse(512, 1160, 820, 430, GRASS_LOW, 1, 0, GRASS_TOP);
}

function drawPuppy(): void {
  // Ground shadow.
  ellipse(512, 905, 300, 48, BLACK, 0.16);
  ellipse(512, 905, 230, 36, BLACK, 0.12);

  // Tail: wagging curve of shrinking circles with a pale tip.
  const tailPts = quad([690, 815], [845, 800], [838, 640], 28);
  tailPts.forEach(([x, y], i) => {
    const t = i / (tailPts.length - 1);
    const c = t > 0.78 ? FUR_LIGHT : FUR_BODY;
    circle(x, y, lerp(36, 20, t), c);
  });

  // Body and belly.
  ellipse(512, 745, 215, 185, FUR_BODY, 1, 0, FUR_BODY_LIGHT);
  ellipse(512, 795, 128, 118, BELLY, 0.95);

  // Hind paws peeking out at the sides.
  ellipse(332, 882, 72, 38, FUR_LIGHT, 1, 0.35);
  ellipse(692, 882, 72, 38, FUR_LIGHT, 1, -0.35);
  polyline([[318, 866], [326, 886]], 4, BROW, 0.7);
  polyline([[344, 862], [348, 884]], 4, BROW, 0.7);
  polyline([[706, 866], [698, 886]], 4, BROW, 0.7);
  polyline([[680, 862], [676, 884]], 4, BROW, 0.7);

  // Collar band (head drawn later overlaps its top edge).
  ellipse(512, 668, 178, 44, COLLAR_DARK);
  ellipse(512, 660, 178, 40, COLLAR);

  // Floppy ears, behind the head.
  ellipse(292, 470, 78, 175, EAR, 1, -0.26, EAR_LIGHT);
  ellipse(732, 470, 78, 175, EAR, 1, 0.26, EAR_LIGHT);
  ellipse(306, 492, 42, 118, INNER_EAR, 0.9, -0.26);
  ellipse(718, 492, 42, 118, INNER_EAR, 0.9, 0.26);

  // Head with wide cheeks and a little forehead tuft.
  circle(332, 558, 72, FUR);
  circle(692, 558, 72, FUR);
  ellipse(512, 445, 255, 230, FUR, 1, 0, FUR_LIGHT);
  // Soft sheen across the top of the head.
  ellipse(430, 300, 150, 80, WHITE, 0.1, -0.35);
  ellipse(474, 236, 24, 15, FUR, 1, -0.4);
  ellipse(512, 224, 26, 17, FUR);
  ellipse(550, 236, 24, 15, FUR, 1, 0.4);

  // Muzzle, nose, smile and tongue.
  ellipse(512, 545, 118, 82, MUZZLE);
  ellipse(512, 578, 27, 36, TONGUE);
  polyline([[512, 556], [512, 596]], 4, TONGUE_LINE, 0.8);
  ellipse(512, 512, 38, 25, NOSE);
  ellipse(499, 503, 11, 6, WHITE, 0.75, -0.4);
  polyline(quad([512, 534], [496, 556], [476, 554], 12), 5, MOUTH);
  polyline(quad([512, 534], [528, 556], [548, 554], 12), 5, MOUTH);

  // Big glossy eyes.
  for (const ex of [425, 599]) {
    ellipse(ex, 455, 36, 46, EYE_DARK);
    ellipse(ex, 468, 26, 30, IRIS, 0.85);
    ellipse(ex, 458, 18, 24, PUPIL);
    circle(ex - 13, 438, 11, WHITE);
    circle(ex + 11, 470, 5, WHITE, 0.9);
    // Upper lid line and two lash flicks on the outer corner.
    polyline(quad([ex - 36, 446], [ex, 404], [ex + 36, 446], 16), 6, LID);
    const dir = ex < 512 ? -1 : 1;
    polyline([[ex + dir * 34, 438], [ex + dir * 48, 428]], 5, LID);
    polyline([[ex + dir * 30, 424], [ex + dir * 42, 410]], 5, LID);
    // Soft brow.
    polyline(quad([ex - 34, 398], [ex, 384], [ex + 34, 398], 12), 7, BROW, 0.75);
  }

  // Blush.
  ellipse(352, 545, 42, 24, BLUSH, 0.5, -0.18);
  ellipse(672, 545, 42, 24, BLUSH, 0.5, 0.18);
  ellipse(352, 545, 24, 13, BLUSH, 0.35, -0.18);
  ellipse(672, 545, 24, 13, BLUSH, 0.35, 0.18);

  // Front legs and paws.
  ellipse(440, 848, 42, 82, FUR_BODY, 1, 0, FUR_BODY_LIGHT);
  ellipse(584, 848, 42, 82, FUR_BODY, 1, 0, FUR_BODY_LIGHT);
  ellipse(440, 908, 50, 30, FUR_LIGHT);
  ellipse(584, 908, 50, 30, FUR_LIGHT);
  polyline([[428, 892], [428, 912]], 4, BROW, 0.7);
  polyline([[452, 892], [452, 912]], 4, BROW, 0.7);
  polyline([[572, 892], [572, 912]], 4, BROW, 0.7);
  polyline([[596, 892], [596, 912]], 4, BROW, 0.7);

  // Heart tag hanging from the collar.
  circle(512, 692, 8, GOLD);
  heart(512, 720, 30, GOLD);
  circle(502, 709, 5, WHITE, 0.7);

  // Daisy tucked by the right ear.
  ellipse(724, 292, 22, 10, GRASS_DARK, 1, 0.6);
  flower(700, 268, 30, WHITE, GOLD);
}

function drawForeground(): void {
  // Floating sparkles and hearts (fixed spots, seeded sizes).
  const spots: Array<readonly [number, number]> = [
    [150, 185],
    [862, 155],
    [118, 425],
    [892, 435],
    [768, 95],
    [248, 92],
    [92, 640],
    [932, 650],
  ];
  for (const [x, y] of spots) {
    sparkle(x, y, 13 + rand() * 9, hex("#ffd93c"), 0.85);
  }
  heart(182, 305, 17, hex("#ff8fab"), 0.75);
  heart(848, 305, 15, hex("#ff8fab"), 0.75);
  heart(120, 540, 12, hex("#ffb3c1"), 0.7);
  heart(905, 545, 12, hex("#ffb3c1"), 0.7);

  // One small butterfly drifting in from the left.
  ellipse(238, 372, 20, 13, hex("#ff8fab"), 0.9, -0.5);
  ellipse(272, 372, 20, 13, hex("#ff8fab"), 0.9, 0.5);
  ellipse(242, 390, 15, 10, hex("#ffb3c1"), 0.9, 0.4);
  ellipse(268, 390, 15, 10, hex("#ffb3c1"), 0.9, -0.4);
  ellipse(255, 380, 5, 16, hex("#7a4a2b"));
  circle(255, 362, 6, hex("#7a4a2b"));
  polyline(quad([252, 358], [240, 344], [232, 342], 8), 3, hex("#7a4a2b"));
  polyline(quad([258, 358], [270, 344], [278, 342], 8), 3, hex("#7a4a2b"));

  // Meadow flowers and grass along the bottom edge.
  const petalColors = [hex("#ff8fab"), WHITE, hex("#ffd93c"), hex("#c3a6e8"), hex("#ffb26b")];
  for (let i = 0; i < 16; i++) {
    const x = 40 + rand() * 944;
    const y = 930 + rand() * 70;
    flower(x, y, 9 + rand() * 6, petalColors[i % petalColors.length], hex("#ffb703"), 0.95);
  }
  for (let i = 0; i < 22; i++) {
    const x = 30 + rand() * 964;
    const y = 955 + rand() * 55;
    grassTuft(x, y, 26 + rand() * 22, GRASS_DARK);
  }
  grassTuft(180, 900, 40, GRASS_DARK);
  grassTuft(850, 895, 44, GRASS_DARK);
  grassTuft(250, 940, 34, GRASS_DARK);
  grassTuft(790, 945, 36, GRASS_DARK);
}

function vignette(): void {
  const cx = SW / 2;
  const cy = SH / 2;
  const maxD = Math.hypot(cx, cy);
  for (let y = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++) {
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const f = 1 - 0.1 * d * d;
      const i = (y * SW + x) * 4;
      fb[i] *= f;
      fb[i + 1] *= f;
      fb[i + 2] *= f;
    }
  }
}

// ------------------------------------------------------------ PNG encoder

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// Pick the filter (None/Sub/Up/Average/Paeth) with the lowest sum of
// absolute signed bytes — a standard, fully deterministic heuristic.
function filterRow(row: Buffer, prev: Buffer | null, bpp: number): Buffer {
  let best: Buffer | null = null;
  let bestScore = Infinity;
  for (let f = 0; f <= 4; f++) {
    const out = Buffer.alloc(row.length + 1);
    out[0] = f;
    let score = 0;
    for (let i = 0; i < row.length; i++) {
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= bpp ? prev[i - bpp] : 0;
      let pred = 0;
      if (f === 1) pred = a;
      else if (f === 2) pred = b;
      else if (f === 3) pred = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      const v = (row[i] - pred) & 0xff;
      out[i + 1] = v;
      score += v < 128 ? v : 256 - v;
    }
    if (score < bestScore) {
      bestScore = score;
      best = out;
    }
  }
  return best as Buffer;
}

function encodePng(rgba: Uint8Array): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = W * 4;
  const rows: Buffer[] = [];
  let prev: Buffer | null = null;
  for (let y = 0; y < H; y++) {
    const row = Buffer.from(rgba.subarray(y * stride, (y + 1) * stride));
    rows.push(filterRow(row, prev, 4));
    prev = row;
  }
  const idat = deflateSync(Buffer.concat(rows), { level: 9 });
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------- main

function downsample(): Uint8Array {
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + (x * SS + dx)) * 4;
          r += fb[i];
          g += fb[i + 1];
          b += fb[i + 2];
        }
      }
      const o = (y * W + x) * 4;
      const n = SS * SS;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
      out[o + 3] = 255;
    }
  }
  return out;
}

function main(): void {
  drawBackground();
  drawPuppy();
  drawForeground();
  vignette();

  const png = encodePng(downsample());
  if (png.length > MAX_BYTES) {
    throw new Error(`entry.png is ${png.length} bytes, over the 1 MiB limit`);
  }

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const target = join(outDir, "entry.png");
  writeFileSync(target, png);

  const hash = createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${target} (${W}x${H}, ${png.length} bytes, sha256 ${hash})`);
}

main();
