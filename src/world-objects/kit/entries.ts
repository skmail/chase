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
    name: "chain", family: "tools/ropes-and-chains",
    load: async () => ({ ...((await import("../objects/chain/generator.ts")) as { default: AnyGenerator }).default, name: "chain", meta: {"title":"Chain or rope","description":"A line of welded iron links or three-strand rope that hangs, lies in a heap or a coil, or goes around a mooring post, with hook, shackle or ring.","tags":["rope","links","hook","anchor","coil","dungeon","harbour"],"where":["harbour","dungeon","industrial"],"era":["any"],"role":["scenery"],"on":["ceiling","ground"],"size":{"width":1.91,"height":0.695,"depth":0.071}} }),
  },
  {
    name: "cliff", family: "nature/rocks",
    load: async () => ({ ...((await import("../objects/cliff/generator.ts")) as { default: AnyGenerator }).default, name: "cliff", meta: {"title":"Cliff","description":"Rock walls, corners, ends, bridges and falls that join into endless lines: same rock, height and seam number at a seam. The next piece goes on by the length and turns by the bend.","tags":["canyon","sandstone","basalt","cave","coast","arch","waterfall","terrain"],"where":["mountain","sea","desert"],"era":["any"],"role":["scenery","climb","wall"],"on":["ground"],"size":{"width":12,"height":4.93,"depth":4.26}} }),
  },
  {
    name: "crow", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/crow/generator.ts")) as { default: AnyGenerator }).default, name: "crow", meta: {"title":"Crow","description":"A black crow, hooded crow, raven, jackdaw, rook or magpie with a strong bill and a soft blue sheen; it walks, hops, pecks, calls, takes off, flies and glides.","tags":["raven","rook","magpie","jackdaw","bird","corvid","flying"],"where":["field","forest","city","graveyard"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":0.439,"height":0.282,"depth":0.128}} }),
  },
  {
    name: "deer", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/deer/generator.ts")) as { default: AnyGenerator }).default, name: "deer", meta: {"title":"Deer and gazelle","description":"A deer on slender legs with grown antlers: stag, roe buck, fallow buck, hind, fawn and reindeer. With ringed horns and a dark flank band it is a gazelle, impala or springbok.","tags":["stag","antlers","fawn","reindeer","antelope","gazelle","impala","springbok"],"where":["forest","field","mountain"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":2.05,"height":2.4,"depth":0.9}} }),
  },
  {
    name: "duck", family: "animals/farm",
    load: async () => ({ ...((await import("../objects/duck/generator.ts")) as { default: AnyGenerator }).default, name: "duck", meta: {"title":"Duck","description":"A duck with a boat-shaped body, a flat bill with a nail, webbed feet and a coloured wing patch; it waddles, dabbles and swims.","tags":["mallard","drake","duckling","poultry","bird","pond"],"where":["river","farm","garden"],"era":["any"],"role":["animal"],"on":["water"],"size":{"width":0.548,"height":0.466,"depth":0.272}} }),
  },
  {
    name: "eagle", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/eagle/generator.ts")) as { default: AnyGenerator }).default, name: "eagle", meta: {"title":"Eagle","description":"A bird of prey with a hooked bill, a brow over the eye, strong talons and real wings that fold and open; it walks, takes off, flaps, glides and soars.","tags":["bald-eagle","golden-eagle","falcon","raptor","bird-of-prey","flying"],"where":["mountain","forest","field"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":0.593,"height":0.606,"depth":0.287}} }),
  },
  {
    name: "elephant", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/elephant/generator.ts")) as { default: AnyGenerator }).default, name: "elephant", meta: {"title":"Elephant","description":"An African or Asian elephant, bull, cow or calf, with wrinkled dusty skin, large ears, tusks and a trunk that hangs, curls or is raised.","tags":["safari","savanna","africa","asia","tusks","mammal","herd"],"where":["field","jungle","river"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":5.04,"height":3.25,"depth":2.47}} }),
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
    name: "forest-debris", family: "nature/ground",
    load: async () => ({ ...((await import("../objects/forest-debris/generator.ts")) as { default: AnyGenerator }).default, name: "forest-debris", meta: {"title":"Forest debris","description":"Loose things on the floor of a wood: fallen branches, sticks, twigs, drifts of dry leaves, cones, acorns, needles and pieces of bark, dry or mossy.","tags":["branch","twigs","fallen-leaves","pine-cone","acorn","bark","litter","moss"],"where":["forest","garden","camp","mountain","swamp"],"era":["any"],"role":["scenery"],"on":["ground"],"size":{"width":1.48,"height":0.17,"depth":0.65}} }),
  },
  {
    name: "fox", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/fox/generator.ts")) as { default: AnyGenerator }).default, name: "fox", meta: {"title":"Fox","description":"A fox with a measured pointed head, very large ears, black stockings and a thick brush with a white tip.","tags":["predator","forest","canine","fennec","arctic"],"where":["forest","field","mountain"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":0.893,"height":0.511,"depth":0.162}} }),
  },
  {
    name: "frog", family: "animals/reptiles",
    load: async () => ({ ...((await import("../objects/frog/generator.ts")) as { default: AnyGenerator }).default, name: "frog", meta: {"title":"Frog","description":"A frog that breathes with its throat, hops, swims and croaks: tree frog, common frog, toad, poison frog, bullfrog, glass frog and horned frog.","tags":["amphibian","toad","tree-frog","bullfrog","poison-frog"],"where":["swamp","river","forest"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":0.066,"height":0.035,"depth":0.083}} }),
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
    name: "heron", family: "animals/birds",
    load: async () => ({ ...((await import("../objects/heron/generator.ts")) as { default: AnyGenerator }).default, name: "heron", meta: {"title":"Heron","description":"A tall wading bird with long thin legs, an S-shaped neck, a dagger bill and wide wings: egret, heron, stork, crane or flamingo; it stalks, strikes at fish, takes off, flies and glides.","tags":["egret","stork","crane","flamingo","ibis","wading-bird","flying","wetland"],"where":["river","swamp","field","harbour"],"era":["any"],"role":["animal"],"on":["ground","water"],"size":{"width":0.67,"height":1.03,"depth":0.2}} }),
  },
  {
    name: "ivy", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/ivy/generator.ts")) as { default: AnyGenerator }).default, name: "ivy", meta: {"title":"Ivy and other climbers","description":"A climbing plant for any wall: ivy, vine, rose, wisteria or beans, with woody stems, layered leaves and hanging shoots.","tags":["climber","vine","wisteria","rose","creeper","wall","leaves"],"where":["garden","village","castle","forest"],"era":["any"],"role":["plant"],"on":["wall"],"size":{"width":2.81,"height":3.04,"depth":0.591}} }),
  },
  {
    name: "key-ring", family: "treasure/keys-and-locks",
    load: async () => ({ ...((await import("../objects/key-ring/generator.ts")) as { default: AnyGenerator }).default, name: "key-ring", meta: {"title":"Keys and key ring","description":"Old iron keys with a toothed bit, ornate and modern keys, a key card, a science fiction key, and a ring with up to seven of them.","tags":["pickup","iron","brass","card","door","dungeon"],"where":["home","dungeon"],"era":["any"],"role":["pickup","puzzle"],"on":["hand"],"size":{"width":0.135,"height":0.017,"depth":0.055}} }),
  },
  {
    name: "lion", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/lion/generator.ts")) as { default: AnyGenerator }).default, name: "lion", meta: {"title":"Lion","description":"A lion with a full mane of single locks, a face traced from photos, a mouth that opens with teeth and tongue, and all gaits: male, lioness, young, old with scars, white, black-maned and cub.","tags":["predator","savanna","enemy"],"where":["field","desert"],"era":["any"],"role":["animal","enemy"],"on":["ground"],"size":{"width":2.75,"height":1.37,"depth":0.8}} }),
  },
  {
    name: "mushroom", family: "nature/plants",
    load: async () => ({ ...((await import("../objects/mushroom/generator.ts")) as { default: AnyGenerator }).default, name: "mushroom", meta: {"title":"Mushroom","description":"Any mushroom from one generator: red cap with white warts, forest bolete, slim groups, shelf fungi on wood, blue fantasy and giant ones.","tags":["toadstool","fungus","forest","fly-agaric","fantasy","giant","bracket-fungus"],"where":["forest","cave"],"era":["any"],"role":["plant"],"on":["ground"],"size":{"width":0.14,"height":0.16,"depth":0.14}} }),
  },
  {
    name: "rabbit", family: "animals/farm",
    load: async () => ({ ...((await import("../objects/rabbit/generator.ts")) as { default: AnyGenerator }).default, name: "rabbit", meta: {"title":"Rabbit","description":"Rabbits and hares with a round back, long hind feet, large eyes and thin ears that stand or hang.","tags":["bunny","hare","pet"],"where":["field","forest","farm"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":0.278,"height":0.267,"depth":0.139}} }),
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
  {
    name: "zebra", family: "animals/wild",
    load: async () => ({ ...((await import("../objects/zebra/generator.ts")) as { default: AnyGenerator }).default, name: "zebra", meta: {"title":"Zebra","description":"A standing, walking or grazing plains zebra with an upright mane, a tufted tail and stripes that bend, fork and end, also as a foal.","tags":["safari","savanna","africa","stripes","equine","mammal"],"where":["field"],"era":["any"],"role":["animal"],"on":["ground"],"size":{"width":2.11,"height":1.73,"depth":0.555}} }),
  },
];
