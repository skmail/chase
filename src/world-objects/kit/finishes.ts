import { UNITS, type Draw } from "./draw.ts";

/** Drawings a style lays over the generator's own, so clay looks like clay on every object. */
export interface Finish {
  draw: Draw;
  relief: Draw;
}

const nothing: Draw = () => {};

function blobs(count: number, radius: [number, number], alpha: number): Draw {
  return (ctx, rng) => {
    for (let i = 0; i < count; i++) {
      const x = rng.range(0, UNITS);
      const y = rng.range(0, UNITS);
      const r = rng.range(...radius);
      const tone = rng.chance(0.5) ? "255,255,255" : "0,0,0";
      const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
      fill.addColorStop(0, `rgba(${tone},${alpha})`);
      fill.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = fill;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  };
}

function strokes(count: number, length: [number, number], width: [number, number], alpha: number): Draw {
  return (ctx, rng) => {
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const x = rng.range(0, UNITS);
      const y = rng.range(0, UNITS);
      const angle = rng.range(-0.6, 0.6);
      const reach = rng.range(...length);
      ctx.strokeStyle = `rgba(${rng.chance(0.5) ? "255,255,255" : "0,0,0"},${rng.range(alpha / 3, alpha)})`;
      ctx.lineWidth = rng.range(...width);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + (Math.cos(angle) * reach) / 2 + rng.range(-12, 12),
        y + (Math.sin(angle) * reach) / 2 + rng.range(-12, 12),
        x + Math.cos(angle) * reach,
        y + Math.sin(angle) * reach
      );
      ctx.stroke();
    }
  };
}

/** A round or long dent with a soft wall, or a hill when `tone` is light. */
function dent(ctx: OffscreenCanvasRenderingContext2D, [x, y, r, long, turn]: readonly [number, number, number, number, number], tone: string, depth: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(1, long);
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [at, part] of [[0, 1], [0.35, 0.93], [0.6, 0.62], [0.82, 0.2], [1, 0]] as const) fill.addColorStop(at, `rgba(${tone},${depth * part})`);
  ctx.fillStyle = fill;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}
/** Thumbs pressed the clay flat: wide dents, prints in some of them, and a few scratches of a tool along wood, straw and fur. */
const thumbs: Draw = (ctx, rng, { lines = 0 }) => {
  for (let i = 0; i < 26; i++) dent(ctx, [rng.range(0, UNITS), rng.range(0, UNITS), rng.range(110, 210), rng.range(1, 1.5), rng.range(0, 3.1)], "255,255,255", 0.3);
  for (let i = 0; i < 17; i++) {
    const [x, y, r, long, turn] = [rng.range(0, UNITS), rng.range(0, UNITS), rng.range(55, 105), rng.range(1.15, 1.5), rng.range(0, 3.1)] as const;
    dent(ctx, [x, y, r, long, turn], "0,0,0", 0.5);
    if (i % 3 !== 0) continue;
    ctx.lineWidth = 3.4;
    for (let ring = 7; ring < r * 0.72; ring += 8.5) {
      ctx.strokeStyle = `rgba(255,255,255,${0.12 * (1 - ring / r)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, ring, ring * long, turn, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (lines === 0) return;
  ctx.lineCap = "round";
  for (let i = 0; i < 14; i++) {
    const [x, y, reach, bend] = [(i + rng.range(0.2, 0.8)) * (UNITS / 14), rng.range(0, UNITS), rng.range(200, 560), rng.range(-16, 16)];
    for (const [wide, alpha] of [[19, 0.1], [9, 0.17]] as const) {
      ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(x, y - reach / 2);
      ctx.quadraticCurveTo(x + bend, y, x, y + reach / 2);
      ctx.stroke();
    }
  }
};

/** Grain of planed wood. It is clear where the thing itself is of wood, and only a breath under paint. */
const grain =
  (alpha: number): Draw =>
  (ctx, rng, { lines = 1 }) => {
    for (let i = 0; i < 34; i++) {
      const x = rng.range(0, UNITS);
      const bend = rng.range(-30, 30);
      ctx.strokeStyle = `rgba(96,48,16,${rng.range(alpha / 3, alpha) * (lines === 0 ? 0.45 : 1)})`;
      ctx.lineWidth = rng.range(3, 13);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      // Ends where it starts, so the grain runs on across the tile edge.
      ctx.bezierCurveTo(x + bend, UNITS / 3, x - bend, (UNITS * 2) / 3, x, UNITS);
      ctx.stroke();
    }
  };

export const FINISHES = {
  none: { draw: nothing, relief: nothing },
  /** Nothing of its own, and it paints a picture also where a wall could be laid. The hand of the style does the rest. */
  flat: { draw: nothing, relief: nothing },
  soft: { draw: blobs(50, [90, 240], 0.07), relief: blobs(40, [80, 200], 0.15) },
  clay: { draw: blobs(30, [120, 260], 0.045), relief: thumbs },
  wood: { draw: grain(0.2), relief: grain(0.16) },
  /** Pressed wool: soft lumps, and hairs that lie in all directions. */
  wool: { draw: nothing, relief: (ctx, rng, vars) => { blobs(260, [18, 60], 0.16)(ctx, rng, vars); strokes(1500, [24, 60], [3, 6], 0.24)(ctx, rng, vars); } },
  paper: { draw: strokes(500, [10, 40], [2, 4], 0.05), relief: blobs(500, [6, 20], 0.2) },
} satisfies Record<string, Finish>;

export type FinishName = keyof typeof FINISHES;

/** Dirt spots and scratches over any texture. */
/** Dirt and use: soft, uneven fields without a visible round form, and a few hairline marks. Large plain walls repeat it, so it stays quiet. */
export function drawWear(amount: number): Draw {
  return (ctx, rng) => {
    // Each field is a crowd of small spots, so no single circle can be seen.
    for (let i = 0; i < 60 * amount; i++) {
      const [x, y, wide, tall] = [rng.range(0, UNITS), rng.range(0, UNITS), rng.range(20, 90), rng.range(20, 90)];
      for (let k = 0; k < 12; k++) {
        const [angle, reach, r] = [rng.range(0, Math.PI * 2), rng.range(0, 1) ** 0.7, rng.range(8, 34)];
        const [cx, cy] = [x + Math.cos(angle) * wide * reach, y + Math.sin(angle) * tall * reach];
        const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        fill.addColorStop(0, `rgba(48,36,24,${0.035 * amount})`);
        fill.addColorStop(1, "rgba(48,36,24,0)");
        ctx.fillStyle = fill;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
    strokes(50 * amount, [10, 60], [0.6, 1.6], 0.22)(ctx, rng, {});
  };
}
