/** How a water bird carries its trunk and its neck: a new table from a measured one. */
import type { BirdSpecies } from "./species.ts";

type XY = readonly [x: number, y: number];
/** The same water bird with a longer or shorter trunk, and more or less upright: the trunk turns about the hips, and the neck stays steep.
 * `curve` turns single sections of the neck, for the S of a swan, and `neck` is its length: the head goes with it. `neckLength` in `BirdBuild` leaves
 * the head at its old place as long as the neck is not bent, so a long neck belongs here. The rows are numbered as in the table of the duck. */
export function stance({ rows, wing, tail, ...rest }: BirdSpecies, upright: number, long: number, { curve = () => 0, neck = 1 }: { curve?: (row: number) => number; neck?: number } = {}): BirdSpecies {
  const [hipX, hipY] = rest.legs.hip;
  const turned = ([x, y]: XY, by: number): XY => [x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by)];
  const onTrunk = ([x, y]: XY): XY => {
    const [u, v] = turned([(x - hipX) * long, y - hipY], upright);
    return [hipX + u, hipY + v];
  };
  const middle = (i: number): XY => [(rows[i]![0][0] + rows[i]![1][0]) / 2, (rows[i]![0][1] + rows[i]![1][1]) / 2];
  let at: XY = [0, 0];
  const own = rows.map(([top, bottom, half], i): BirdSpecies["rows"][number] => {
    const share = Math.min(Math.max((13 - i) / 6, 0), 1);
    const by = upright * share * share * (3 - 2 * share) + curve(i);
    if (i === 0) at = onTrunk(middle(0));
    else {
      const [a, b] = [middle(i - 1), middle(i)];
      const more = i > 8 && i <= 13 ? neck : 1;
      const [u, v] = turned([(b[0] - a[0]) * (i <= 8 ? long : more), (b[1] - a[1]) * more], by);
      at = [at[0] + u, at[1] + v];
    }
    const place = (p: XY): XY => {
      const [u, v] = turned([p[0] - middle(i)[0], p[1] - middle(i)[1]], by);
      return [at[0] + u, at[1] + v];
    };
    return [place(top), place(bottom), half];
  });
  // The head does not turn: it only goes where the neck brings it.
  const [dx, dy] = [at[0] - middle(17)[0], at[1] - middle(17)[1]];
  const moved = ([x, y]: XY): XY => [x + dx, y + dy];
  const bill = (list: BirdSpecies["head"]["upper"]) => list.map(([top, bottom, half]) => [moved(top), moved(bottom), half] as const);
  const { head } = rest;
  return {
    ...rest,
    rows: own,
    wing: { ...wing, shoulder: onTrunk(wing.shoulder), elbow: onTrunk(wing.elbow), wrist: onTrunk(wing.wrist), hand: onTrunk(wing.hand), tip: onTrunk(wing.tip), ...(wing.inner && { inner: onTrunk(wing.inner) }), flight: [wing.flight[0] * long, wing.flight[1] * long] },
    tail: { ...tail, at: onTrunk(tail.at), angle: tail.angle - upright * 0.9 },
    head: { ...head, eye: { ...head.eye, at: moved(head.eye.at) }, upper: bill(head.upper), lower: bill(head.lower), nostril: moved(head.nostril), comb: { back: moved(head.comb.back), front: moved(head.comb.front) }, face: { ...head.face, at: moved(head.face.at) }, wattle: moved(head.wattle), lobe: moved(head.lobe) },
  };
}
