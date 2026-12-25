import type { AnyGenerator } from "./contract.ts";

/** The content of an object's meta.json. `tools/lint.ts` checks its form, and the mesh check measures `size`. */
export interface Meta {
  title: string;
  description: string;
  tags: string[];
  /** Metres, for the first preset with seed 1 in the realistic style. */
  size: { width: number; height: number; depth: number };
}

export interface WorldObject extends AnyGenerator {
  /** The folder name, which is unique in the whole world. */
  name: string;
  meta: Meta;
}

export interface Entry {
  name: string;
  /** `domain/family`, such as `nature/trees`. */
  family: string;
  load(): Promise<WorldObject>;
}

/** The objects in this project. get_object of the MCP server "world" adds to this list. */
export const LIBRARY: Entry[] = [
  {
    name: "any-bush", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/any-bush/generator.ts")) as { default: AnyGenerator }).default, name: "any-bush", meta: {"title":"Any bush","description":"One generator for bushes and hedges: round, wild, flowering, with berries, clipped to a ball, cone or wall piece, low cover, bare in winter.","tags":["shrub","hedge","topiary","garden","berries","ground-cover"],"where":["forest","garden","field"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":1.48,"height":1.2,"depth":1.44}} }),
  },
  {
    name: "any-plant", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/any-plant/generator.ts")) as { default: AnyGenerator }).default, name: "any-plant", meta: {"title":"Any plant","description":"One generator for small plants without a pot: tomato, fern, monstera, snake plant, sunflower, lavender, succulent, ivy and any mix.","tags":["houseplant","flower","herb","vegetable","fern","succulent","ivy"],"where":["garden","home","forest"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":0.56,"height":0.94,"depth":0.58}} }),
  },
  {
    name: "any-tree", family: "nature/trees",
    load: async () => ({ ...((await import("../objects/any-tree/generator.ts")) as { default: AnyGenerator }).default, name: "any-tree", meta: {"title":"Any tree","description":"One generator for every tree: oak, spruce, willow, palm, bamboo, bonsai, any mix, and dead ones: broken, hollow, burnt, uprooted.","tags":["broadleaf","conifer","palm","forest","bonsai","dead-tree","driftwood"],"where":["forest","field","garden"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":16.8,"height":12.5,"depth":16.9}} }),
  },
  {
    name: "boulder", family: "nature/rocks",
    load: async () => ({ ...((await import("../objects/boulder/generator.ts")) as { default: AnyGenerator }).default, name: "boulder", meta: {"title":"Boulder","description":"A weathered granite boulder with fracture planes, cracks, lichen rosettes, a damp mossy foot and earth, broken stones and grass around it.","tags":["granite","stone","lichen","moss","forest","mountain","cliff"],"where":["mountain","field","forest","river","desert"],"era":["any"],"role":["scenery","cover"],"on":["ground"],"size":{"width":2.48,"height":1.99,"depth":2.53}} }),
  },
  {
    name: "cliff", family: "nature/rocks",
    load: async () => ({ ...((await import("../objects/cliff/generator.ts")) as { default: AnyGenerator }).default, name: "cliff", meta: {"title":"Cliff","description":"Rock walls, corners, ends, bridges and falls that join into endless lines: same rock, height and seam number at a seam. The next piece goes on by the length and turns by the bend.","tags":["canyon","sandstone","basalt","cave","coast","arch","waterfall","terrain"],"where":["mountain","sea","desert"],"era":["any"],"role":["scenery","climb","wall"],"on":["ground"],"size":{"width":12,"height":4.93,"depth":4.26}} }),
  },
  {
    name: "deer", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/deer/generator.ts")) as { default: AnyGenerator }).default, name: "deer", meta: {"title":"Deer","description":"A deer on slender legs with grown antlers: red stag, roe buck, spotted fallow buck with flat antlers, hind, fawn, white stag and reindeer.","tags":["stag","buck","antlers","fawn","reindeer","forest"],"where":["forest","field","mountain"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":2.05,"height":2.4,"depth":0.9}} }),
  },
  {
    name: "fallen-log", family: "nature/trees",
    load: async () => ({ ...((await import("../objects/fallen-log/generator.ts")) as { default: AnyGenerator }).default, name: "fallen-log", meta: {"title":"Fallen log","description":"Trunks that lie on the ground: a fresh log, a fallen trunk with branches, hollow, mossy and rotten, a bench with a flat top, a stack, birch.","tags":["wood","forest","bench","stack","birch","moss","firewood"],"where":["forest","camp"],"era":["any"],"role":["plant","cover"],"on":["ground"],"size":{"width":1.9,"height":0.45,"depth":0.5}} }),
  },
  {
    name: "fern", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/fern/generator.ts")) as { default: AnyGenerator }).default, name: "fern", meta: {"title":"Fern","description":"Feathered fronds that uncurl from one crown: lady fern, sword fern, bracken on tall stalks, tree fern, a dry one and young curled shoots.","tags":["frond","bracken","forest","undergrowth","jungle","fiddlehead"],"where":["forest","jungle","swamp"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":1.2,"height":0.538,"depth":1.3}} }),
  },
  {
    name: "grass-clump", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/grass-clump/generator.ts")) as { default: AnyGenerator }).default, name: "grass-clump", meta: {"title":"Wild grass clump","description":"A tussock of wild grass with veined, arching blades that dry at the tips, old straw around the crown and a few stems with seed heads.","tags":["meadow","tussock","ground-cover","field","seed-head"],"where":["field","garden"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":0.36,"height":0.27,"depth":0.33}} }),
  },
  {
    name: "ground", family: "nature/ground",
    load: async () => ({ ...((await import("../objects/ground/generator.ts")) as { default: AnyGenerator }).default, name: "ground", meta: {"title":"Ground","description":"A piece of ground with up to four of 28 kinds, from meadow and snow to cobbles, as a patch under one object or as tiles that join without an end.","tags":["earth","grass","sand","gravel","snow","terrain","floor","tile"],"where":["field","forest","desert","snow","garden"],"era":["any"],"role":["floor"],"on":["ground"],"size":{"width":4,"height":0.18,"depth":4}} }),
  },
  {
    name: "ivy", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/ivy/generator.ts")) as { default: AnyGenerator }).default, name: "ivy", meta: {"title":"Ivy and other climbers","description":"A climbing plant for any wall: ivy, vine, rose, wisteria or beans, with woody stems, layered leaves and hanging shoots.","tags":["climber","vine","wisteria","rose","creeper","wall","leaves"],"where":["garden","village","castle","forest"],"era":["any"],"role":["plant"],"on":["wall"],"size":{"width":2.81,"height":3.04,"depth":0.591}} }),
  },
  {
    name: "lion", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/lion/generator.ts")) as { default: AnyGenerator }).default, name: "lion", meta: {"title":"Lion","description":"A lion with a full mane of single locks, a face traced from photos, and all gaits: male, lioness, young, old with scars, white, black-maned and cub.","tags":["predator","savanna","enemy"],"where":["field","desert"],"era":["any"],"role":["animal","enemy"],"on":["ground"],"size":{"width":2.75,"height":1.37,"depth":0.8}} }),
  },
  {
    name: "mushroom", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/mushroom/generator.ts")) as { default: AnyGenerator }).default, name: "mushroom", meta: {"title":"Mushroom","description":"Any mushroom from one generator: red cap with white warts, forest bolete, slim groups, shelf fungi on wood, blue fantasy and giant ones.","tags":["toadstool","fungus","forest","fly-agaric","fantasy","giant","bracket-fungus"],"where":["forest","cave"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":0.14,"height":0.16,"depth":0.14}} }),
  },
  {
    name: "reeds", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/reeds/generator.ts")) as { default: AnyGenerator }).default, name: "reeds", meta: {"title":"Reeds","description":"Plants of a bank or a swamp: common reed with feathery heads, cattail, bulrush, a sedge tuft, papyrus and giant reed, as a patch or a row.","tags":["cattail","papyrus","sedge","bulrush","swamp","pond","riverbank"],"where":["swamp","river"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":2.33,"height":2.65,"depth":2.12}} }),
  },
  {
    name: "river-stones", family: "nature/rocks",
    load: async () => ({ ...((await import("../objects/river-stones/generator.ts")) as { default: AnyGenerator }).default, name: "river-stones", meta: {"title":"River stones","description":"Smooth stones worn round by water, settled against each other: one stone, a few, a ring, a balanced tower, a heap or a whole bank.","tags":["pebble","cobble","stream","beach","garden","cairn","zen"],"where":["river","garden","sea"],"era":["any"],"role":["scenery"],"on":["ground"],"size":{"width":0.663,"height":0.208,"depth":0.719}} }),
  },
  {
    name: "road", family: "street/roads",
    load: async () => ({ ...((await import("../objects/road/generator.ts")) as { default: AnyGenerator }).default, name: "road", meta: {"title":"Road","description":"Pieces of road that join without a seam: straight, curve, T junction, crossing, dead end and parking bay, with kerbs, pavement, lines and drains.","tags":["asphalt","pavement","kerb","crossing","zebra","cobbles","dirt-track","tile"],"where":["road","city"],"era":["modern"],"role":["floor"],"on":["ground"],"size":{"width":10.9,"height":0.212,"depth":10}} }),
  },
  {
    name: "tree-stump", family: "nature/trees",
    load: async () => ({ ...((await import("../objects/tree-stump/generator.ts")) as { default: AnyGenerator }).default, name: "tree-stump", meta: {"title":"Tree stump","description":"What stays of a cut or broken tree, with bark, rings, cracks and roots: sawn, axed, storm broken, hollow, chopping block or with young shoots.","tags":["wood","forest","roots","chopping-block","moss","rings"],"where":["forest","farm"],"era":["any"],"role":["plant","scenery"],"on":["ground"],"size":{"width":1.88,"height":0.57,"depth":1.74}} }),
  },
];
