/** Four more rocks: red sandstone in bands, limestone that rain dissolved, young lava, and the ice of a glacier. */
import type { Pixel } from "../../../kit/draw.ts";
import { sheets } from "./sheets.ts";

const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
/** A fixed number from 0 to 1 for a whole number. */
const own = (level: number) => (((level * 0.618) % 1) + 1) % 1;

/** Sand and clay in turns: thin beds, each with its own red, that break off at upright joints. */
export const redSandstone: Pixel = (x, y, noise, [r, g, b], { strong, stains }) => {
  const wide = noise.fbm(x, y, { across: 2, up: 2, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 15, up: 20, octaves: 3 });
  // 18 beds in one picture, thick and thin ones. The last one meets the first.
  const at = (((y + wide * 9 + mid * 2) / 1024) * 18 + 0.42 * Math.sin((y / 1024) * Math.PI * 10) + 18 * 4) % 18;
  const bed = Math.floor(at);
  const [tone, past] = [own(bed * 7 + 3), at - bed];
  const lip = clamp(1 - Math.min(past, 1 - past) * 9);
  // Only the hard beds have upright joints, and those are open here and closed there.
  const joint = noise.cells(x + mid * 12 + own(bed) * 700, y * 0.4 + bed * 60, 7, 4);
  const crack = clamp(1 - joint.edge * 11) * clamp(tone * 4 - 2.2) * clamp(noise.fbm(x + 310, y, { across: 4, up: 6, octaves: 2 }) * 3 + 0.35);
  const [plate, step] = sheets(noise, x + 70, y, [4, 7, 5]);
  const thin = noise.fbm(x, y + wide * 9, { across: 3, up: 96, octaves: 2 });
  const fine = noise.fbm(x, y, { across: 230, up: 230, octaves: 2 });
  const film = clamp(noise.fbm(x + 90, y + 400, { across: 11, up: 2, octaves: 4 }) * 2 - 0.25) * Number(stains);
  const much = 0.45 + 0.55 * Number(strong);
  const light = 1 + (tone - 0.45) * 0.3 * much + plate * 0.05 + thin * 0.03 + mid * 0.05 + fine * 0.05 - lip * 0.055 - crack * 0.07 - step * 0.05 - film * 0.24;
  const pale = (tone - 0.45) * 0.12 * much;
  return [r * light * (1 - pale * 0.3), g * light * (1 + pale), b * light * (1 + pale * 1.4), 0.5 + (tone - 0.5) * 0.3 * much + plate * 0.14 + thin * 0.03 + mid * 0.04 + fine * 0.01 - lip * 0.1 - crack * 0.12];
};

/** Heights of the joints between the beds of limestone, as shares of one picture: thick and thin beds in turns. */
const JOINTS = [0.06, 0.29, 0.38, 0.7, 0.81] as const;
/** Thick pale beds. The joints between them open and close again, rain left soft upright grooves under them, and a few holes come in groups. */
export const limestone: Pixel = (x, y, noise, [r, g, b], { stains }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 16, up: 14, octaves: 4 });
  const at = ((y + wide * 30 + mid * 7) / 1024 + 4) % 1;
  // How far the next joint above lies, and the nearest one.
  let [under, near] = [1, 1];
  for (const [i, joint] of JOINTS.entries()) {
    const far = joint - at < 0 ? joint - at + 1 : joint - at;
    under = Math.min(under, far);
    near = Math.min(near, Math.min(far, 1 - far) / (0.4 + own(i * 3 + 1)));
  }
  const open = clamp(noise.fbm(x + 200, y * 0.5, { across: 5, up: 2, octaves: 2 }) * 2.6 + 0.35);
  const seam = clamp(1 - near * 130) * open;
  const groove = noise.ridged(x + mid * 16, y * 0.4 + wide * 40, { across: 9, up: 2, octaves: 3 }) - 0.45;
  const cut = clamp(groove * 1.8) * clamp(1 - under * 5) * clamp(0.3 + noise.fbm(x + 700, y, { across: 3, up: 3, octaves: 1 }) * 2);
  const pit = noise.cells(x + mid * 14, y + mid * 14, 19, 25);
  const hole = pit.id > 0.6 ? clamp((pit.edge - 0.2) * 2.6) * clamp(noise.fbm(x, y, { across: 3, up: 4, octaves: 2 }) * 3.6 - 0.9) : 0;
  const [plate, lip] = sheets(noise, x + 30, y, [4, 4, 5]);
  const [chip, rim] = sheets(noise, x + 420, y + mid * 12, [10, 9, 4]);
  const fine = noise.fbm(x, y, { across: 215, up: 215, octaves: 2 });
  const run = clamp(noise.fbm(x + 90, y + 400, { across: 8, up: 2, octaves: 4 }) * 2 - 0.35) * Number(stains);
  const ochre = clamp(noise.fbm(x + 500, y + 100, { across: 5, up: 3, octaves: 4 }) * 2 - 0.4);
  const light = 1 + wide * 0.06 + mid * 0.06 + plate * 0.06 + chip * 0.04 + fine * 0.045 - seam * 0.07 - cut * 0.05 - hole * 0.1 - lip * 0.05 - rim * 0.03 - run * 0.14;
  return [r * light * (1 + ochre * 0.09), g * light, b * light * (1 - ochre * 0.16), 0.55 + plate * 0.18 + chip * 0.08 + mid * 0.06 + fine * 0.01 - seam * 0.13 - cut * 0.13 - hole * 0.2];
};

/** Lava that broke while it still flowed: rough crusts over each other, torn along the flow, full of gas holes, and red where hot air came through. */
export const lava: Pixel = (x, y, noise, [r, g, b]) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 17, up: 19, octaves: 4 });
  const [crust, lip] = sheets(noise, x + mid * 16, y + wide * 20, [4, 5, 5]);
  const [flake, edge] = sheets(noise, x + 340 + mid * 9, y, [11, 13, 5]);
  const torn = noise.ridged(x + mid * 12, y + wide * 18, { across: 7, up: 15, octaves: 3 }) - 0.5;
  const bubble = noise.cells(x + mid * 4, y, 95, 95);
  const hole = bubble.id > 0.6 ? clamp((bubble.edge - 0.14) * 4) : 0;
  const fine = noise.fbm(x, y, { across: 220, up: 220, octaves: 2 });
  const burnt = clamp(noise.fbm(x + 500, y + 100, { across: 4, up: 4, octaves: 4 }) * 2.4 - 0.45);
  const light = 1 + wide * 0.09 + mid * 0.11 + crust * 0.07 + flake * 0.07 + torn * 0.1 + fine * 0.06 - lip * 0.09 - edge * 0.06 - hole * 0.12;
  return [r * light * (1 + burnt * 0.34), g * light * (1 + burnt * 0.05), b * light * (1 - burnt * 0.08), 0.5 + crust * 0.2 + flake * 0.13 + torn * 0.16 + mid * 0.09 + fine * 0.014 - hole * 0.09];
};

/** Old snow pressed to ice: it breaks in wide hollow shells, blue where it is fresh, and every few years there is a line of dust. */
export const ice: Pixel = (x, y, noise, [r, g, b], { strong }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 9, up: 9, octaves: 3 });
  const at = (((y + wide * 60 + mid * 14) / 1024) * 4 + 16) % 4;
  const [year, past] = [Math.floor(at), at - Math.floor(at)];
  const dust = clamp(1 - past * 9) * (0.35 + 0.65 * own(year * 5 + 2)) * Number(strong) * clamp(0.7 + mid);
  const [plate, lip] = sheets(noise, x + 70, y, [4, 3, 5]);
  const [shell, rim] = sheets(noise, x + 410, y + mid * 20, [9, 7, 4]);
  const fine = noise.fbm(x, y, { across: 210, up: 210, octaves: 2 });
  const blue = clamp(noise.fbm(x + 500, y + 100, { across: 3, up: 2, octaves: 3 }) * 1.6 + 0.3 + plate * 0.35);
  const light = 1.02 + plate * 0.04 + shell * 0.03 + mid * 0.03 + fine * 0.012 - dust * 0.13 - lip * 0.04 - rim * 0.025;
  return [r * light * (1 - blue * 0.2 + dust * 0.05), g * light * (1 - blue * 0.05), b * light * (1 - dust * 0.1), 0.52 + plate * 0.2 + shell * 0.12 + mid * 0.06 + fine * 0.006 - dust * 0.04];
};
