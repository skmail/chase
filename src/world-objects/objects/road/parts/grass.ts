import type * as MATHS from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import grassClump from "../../grass-clump/generator.ts";
import type { Site } from "./fittings.ts";
import { rise } from "./plan-kit.ts";
import { moundAt, spotAt } from "./strips.ts";

/** Each tuft has a few thousand triangles, so a piece of road has only some of them. The drawing shows the short grass. */
const MOST = 12;

/** Tufts on the shoulder, behind the kerb and in the joint at its foot. */
export function addTufts({ rng, use, theme }: Pick<BuildContext, "rng" | "use" | "theme">, { plan, height, look }: Site, p: { weeds: number; grass: number; grassColor: string }): MATHS.Object3D[] {
  const green = rng.fork("grass");
  const taken = new Set<unknown>();
  const planted: MATHS.Vector3[] = [];
  const strips = [...plan.strips, ...plan.islands];
  return strips.flatMap((strip) => {
    const { stations, width, mound } = strip;
    const paved = strip.paved && mound === undefined;
    // The pipe of a machine world lies there.
    if (theme.machinery > 0 && strip === plan.strips.at(-1)) return [];
    const wanted = stations.at(-1)!.s * (paved ? p.weeds * 0.5 : p.grass * 0.5 + p.weeds * 0.3);
    const kerb = paved ? look.kerbWidth : 0.03;
    return Array.from({ length: Math.round(Math.min(wanted, MOST / strips.length)) }).flatMap(() => {
      const station = green.pick(stations);
      const [turn, tall, share] = [green.range(0, 6.28), green.range(0.85, 1.15), green.range(0.3, 0.86)];
      // A very low kerb has no corner at its foot: the straw would lie on the stones.
      const isFoot = green.chance(0.55) && look.kerbHeight > 0.05;
      if (station.calm < 0.9 || station.drop > 0 || taken.has(station)) return [];
      taken.add(station);
      const [u, v] = spotAt(strip, station, paved ? (isFoot ? -0.012 : kerb + 0.006) : width * share, kerb);
      const lift = isFoot ? 0 : look.kerbHeight - 0.012;
      const ground = mound === undefined ? look.bank * rise(0.12, 0.55, share) * 0.96 : moundAt(look, mound, share);
      const y = height(...station.at) + (paved ? lift : ground);
      // The straw at its foot lies flat, so the clump stands a little in the ground.
      const at = plan.place(u, v, y - 0.02);
      if (planted.some((other) => other.distanceTo(at) < 0.5)) return [];
      planted.push(at);
      const tuft = use(grassClump, { ...grassClump.presets.shortMeadow, tillers: 20, heads: 0, leaf: p.grassColor }, 2);
      tuft.position.copy(at);
      tuft.rotation.y = turn;
      tuft.scale.setScalar(tall * (paved ? 0.8 : 1));
      return [tuft];
    });
  });
}
