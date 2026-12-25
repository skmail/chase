/** A small picture of a laid surface for the sidebar, put together from the baked bodies. */
import * as MATHS from "../../maths/index.ts";
import type { Laid } from "./spec.ts";
import { pieceTexture } from "./store.ts";

const SIZE = 128;
/** Rows of pieces on it. */
const ROWS = 5;

export function laidSwatch(laid: Laid, color: string): OffscreenCanvas {
  const { data, width, height, depth } = pieceTexture(laid.piece).image as { data: Uint8Array; width: number; height: number; depth: number };
  const ctx = new OffscreenCanvas(SIZE, SIZE).getContext("2d")!;
  const image = ctx.createImageData(SIZE, SIZE);
  const tones = (laid.plaster && laid.plaster.left > 0.5 ? [laid.plaster.color, laid.plaster.color, laid.plaster.color] : [color, laid.second, laid.bed]).map((c) => {
    const rgb = parseInt(new MATHS.Color(c).getHexString(), 16);
    return [rgb >> 16, (rgb >> 8) & 255, rgb & 255] as const;
  });
  const across = Math.max((ROWS * laid.rise) / laid.wide, 1);
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i += 4) {
      const [py, row] = [((SIZE - 1 - y) / SIZE) * ROWS, Math.floor(((SIZE - 1 - y) / SIZE) * ROWS)];
      const px = (x / SIZE) * across + (row * laid.offset) % 1;
      const piece = (Math.floor(px) * 5 + row * 3) % depth;
      const at = ((piece * height + Math.floor((py % 1) * height)) * width + Math.floor((px % 1) * width)) * 4;
      const [r, g, b] = tones[data[at + 2]! < 20 ? 2 : piece % 4 === 0 ? 1 : 0]!;
      const light = 0.6 + (data[at + 3]! / 255) * 0.8;
      image.data.set([r * light, g * light, b * light, 255], i);
    }
  }
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}
