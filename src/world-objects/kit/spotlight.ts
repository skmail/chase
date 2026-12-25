/** Shows where one texture is on the object: every other surface fades to plain paper, and comes back. */
import * as MATHS from "../maths/index.ts";
import { luminance, mix, output, uniform, vec3, vec4 } from "three/tsl";

/** Seconds for the way there or back. */
const FADE = 0.18;

/** By the name of the surface: how far it has faded. */
const faded = new Map<string, ReturnType<typeof uniform<"float", number>>>();
let chosen: string | undefined;
let last = 0;

const isPale = (name: string) => chosen !== undefined && name !== chosen;

/** The colour of a surface, or paper with the same light on it. `lit` is what the material would show without this. */
export function fadeable(name: string, lit: MATHS.Node<"vec4"> = output) {
  const share = faded.get(name) ?? uniform(isPale(name) ? 1 : 0);
  faded.set(name, share);
  const paper = vec3(luminance(lit.rgb).mul(0.45).add(0.46));
  return vec4(mix(lit.rgb, paper, share), lit.a);
}

/** Without a name every surface comes back. */
export function spotlight(name: string | undefined): void {
  chosen = name;
  last = performance.now();
}

/** Moves on, and says whether there is something new to draw. */
export function stepSpotlight(): boolean {
  const now = performance.now();
  const way = (now - last) / 1000 / FADE;
  last = now;
  let isMoving = false;
  for (const [name, share] of faded) {
    const goal = isPale(name) ? 1 : 0;
    if (share.value === goal) continue;
    share.value += Math.sign(goal - share.value) * Math.min(way, Math.abs(goal - share.value));
    isMoving = true;
  }
  return isMoving;
}
