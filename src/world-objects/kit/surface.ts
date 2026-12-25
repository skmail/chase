import * as MATHS from "../maths/index.ts";
import { cameraProjectionMatrix, cross, dFdx, dFdy, dot, faceDirection, float, fwidth, log2, luminance, materialColor, materialNormal, max, mix, normalize, normalMap, normalView, normalWorldGeometry, output, positionViewDirection, positionView, positionWorld, saturation, screenSize, smoothstep, texture as pictureAt, uniform, uv, vec2, vec4, vertexColor } from "three/tsl";
import { UNITS } from "./draw.ts";
import { laidNodes, numbersOf } from "./laid/shader.ts";
import { laidSwatch } from "./laid/swatch.ts";
import { PATCH_RANGE, PATCH_SIZE, type Patches } from "./patches.ts";
import { describeSurface, type SurfaceInfo, type SurfaceSpec } from "./describe.ts";
import { fadeable } from "./spotlight.ts";
import type { Sharpness } from "./contract.ts";
import type { Style, Theme } from "./styles.ts";
import { toned } from "./tones.ts";
import { flowOn, refillWater } from "./water.ts";
import { CUT, finish, HOLE, mapsSize, paintMaps, type Maps } from "./texture.ts";

export type { SurfaceInfo, SurfaceSpec } from "./describe.ts";

type SurfaceMaterial = MATHS.MeshStandardNodeMaterial | MATHS.MeshBasicNodeMaterial;
interface Pictures {
  map: MATHS.Texture;
  normalMap: MATHS.Texture | null;
  kind: string;
  /** false for pictures that stand in until the real ones are painted. */
  final: boolean;
  /** The textures belong to another entry. */
  borrowed?: boolean;
}
/** Both in order of last use, the oldest first. */
const pictures = new Map<string, Pictures>();
const materials = new Map<string, { material: SurfaceMaterial; mapsKey: string | null }>();
const specs = new WeakMap<MATHS.Material, SurfaceSpec>();
/** Everything that a material was made from. */
export interface SurfaceLook {
  info: SurfaceInfo;
  style: Style;
  theme: Theme;
}
const looks = new WeakMap<MATHS.Material, SurfaceLook>();
export const lookOf = (material: MATHS.Material): SurfaceLook => looks.get(material)!;

function touch<T>(cache: Map<string, T>, key: string): T | undefined {
  const entry = cache.get(key);
  if (entry === undefined) return undefined;
  cache.delete(key);
  cache.set(key, entry);
  return entry;
}

export function finalMaps(): string[] {
  return [...pictures].filter(([, { final }]) => final).map(([key]) => key);
}

/** These and the ones that a game waits for: nobody paints them again. */
export function knownMaps(): string[] {
  return [...pictures].filter(([, { borrowed }]) => !borrowed).map(([key]) => key);
}

/** The kinds of surface that have a picture, so nobody has to wait for the next one. */
export function kindsShown(): string[] {
  return [...new Set([...pictures.values()].map(({ kind }) => kind))];
}

/** The same surface in another size is the best stand-in, then the newest picture of its kind. */
function standIn(mapsKey: string, kind: string): Pictures | undefined {
  const surface = mapsKey.slice(mapsKey.indexOf(" "));
  const all = [...pictures];
  const found = all.findLast(([key, entry]) => entry.final && key.endsWith(surface)) ?? all.findLast(([, entry]) => entry.kind === kind && !entry.borrowed);
  return found && { ...found[1], final: false, borrowed: true };
}

function toTexture(picture: OffscreenCanvas | ImageBitmap, metres: number, colorSpace: string): MATHS.Texture {
  const texture = new MATHS.Texture(picture);
  texture.needsUpdate = true;
  texture.wrapS = texture.wrapT = MATHS.RepeatWrapping;
  texture.repeat.setScalar(1 / metres);
  texture.colorSpace = colorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** Makes these the pictures of every material with this key, and of those that wait for another picture of this kind. */
export function setMaps({ mapsKey, kind, metres }: Pick<SurfaceInfo, "metres" | "kind"> & { mapsKey: string }, maps: Maps<OffscreenCanvas | ImageBitmap>, crisp: boolean, final: boolean): void {
  const old = pictures.get(mapsKey);
  if (old?.final) return;
  if (!final) {
    const surface = mapsKey.slice(mapsKey.indexOf(" "));
    if ([...pictures].some(([key, entry]) => entry.final && key.endsWith(surface))) return;
  }
  const map = toTexture(maps.color, metres, MATHS.SRGBColorSpace);
  if (crisp) map.magFilter = MATHS.NearestFilter;
  const normalMap = maps.normal && toTexture(maps.normal, metres, MATHS.NoColorSpace);
  const made = { map, normalMap, kind, final };
  pictures.set(mapsKey, made);
  for (const [key, entry] of pictures) if (entry.borrowed && entry.kind === kind) pictures.set(key, { ...made, final: false, borrowed: true });
  for (const { material, mapsKey: wanted } of materials.values()) if (wanted && pictures.get(wanted)?.map === map) usePictures(material, made);
  if (old) discard(old);
}

function discard({ map, normalMap, borrowed }: Pictures): void {
  if (borrowed) return;
  map.dispose();
  normalMap?.dispose();
}

function usePictures(material: SurfaceMaterial, { map, normalMap }: Pick<Pictures, "map" | "normalMap">): void {
  material.map = map;
  if (material.userData.pixels) (material.userData.pixels as { value: MATHS.Texture }).value = map;
  if (normalMap && "normalMap" in material) material.normalMap = normalMap;
  refillWater(material, map, normalMap);
}

function createMaterial(style: Style): SurfaceMaterial {
  if (style.light === "none") return new MATHS.MeshBasicNodeMaterial();
  // Matte in this one place, so no object can shine.
  return new MATHS.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.95 });
}

/** Glass shows more of itself at a flat angle, and where dust lies on it. */
function glassOpacity(clear: number, color: string) {
  const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
  const bare = mix(float(1 - clear), float(1 - clear * 0.35), facing.oneMinus().pow(4));
  const dust = luminance(materialColor.rgb).sub(luminance(uniform(new MATHS.Color(color)))).mul(3).clamp(0, 1);
  return mix(bare, float(1), dust);
}

/** One sees the side of a flame through thin fire, and its middle through much. Cool, red tips are nearly gone. */
function flameOpacity(isEven: boolean) {
  const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
  const heat = smoothstep(0.12, 0.8, vertexColor().g);
  return facing.pow(isEven ? 0.4 : 1.7).mul(mix(float(0.42), float(0.95), heat));
}

/**
 * How much hair is at a point. Small copies of the picture mix hairs with holes, and then fur would get thin far away. So it
 * counts for more there: `level` is how many times a point of the screen is larger than a hair. The raw WebGPU shader does the same.
 */
function strandCover(metres: number) {
  const place = uv().mul(UNITS / HAIR_UNITS / metres);
  const [across, down] = [dFdx(place), dFdy(place)];
  const level = log2(max(across.dot(across), down.dot(down), 1)).mul(0.5);
  // With a picture it has four numbers, and its type does not know that.
  return (materialColor as unknown as MATHS.Node<"vec4">).a.sub(HOLE).div(1 - HOLE).mul(level.mul(0.25).add(1)).clamp(0, 1);
}
/** Points of the screen with less leaf than this are left out. */
const LEAST = 0.04;
/** A leaf always looks at least this much to the eye, as a cosine. */
const LEAF_TO_EYE = 0.35;

/**
 * How much of a point of the screen leaves cover. Near, the edge of a leaf is sharp. Where a point is larger than the points of the
 * picture, its small copy already tells the covered share, so a crown covers the same area at each distance and stays airy.
 */
function leafCover(metres: number) {
  const place = uv().mul(UNITS / metres);
  const [across, down] = [dFdx(place), dFdy(place)];
  const level = log2(max(across.dot(across), down.dot(down), 1)).mul(0.5);
  const cover = leafShare();
  const sharp = max(float(1).div(max(fwidth(cover), 0.001)), 1);
  // The samples of a point are taken in the same order by each card, so cards behind each other hide less than they should.
  const hidden = level.mul(0.03).add(1);
  // A card that is seen from its side would be a streak.
  const facing = normalize(cross(dFdx(positionView), dFdy(positionView))).dot(positionViewDirection).abs();
  return cover.sub(0.5).mul(mix(sharp, float(1), smoothstep(0, 1.5, level))).add(0.5).mul(hidden).clamp(0, 1).mul(smoothstep(0.06, 0.22, facing));
}
const leafShare = () => (materialColor as unknown as MATHS.Node<"vec4">).a.sub(HOLE).div(1 - HOLE).clamp(0, 1);
/** How deep light goes into fur, in metres. */
const SHADOW_DEPTH = 0.04;
/** About the width of a hair in a drawing. */
const HAIR_UNITS = 3;

/** One picture for each mesh that has patches. A new state of the mesh draws into the same one, so no shader is built again. */
const patchPictures = new Map<string, { picture: MATHS.DataTexture; gain: MATHS.UniformNode<"float", number> }>();
function patchPicture(name: string) {
  const known = patchPictures.get(name);
  if (known) return known;
  const picture = new MATHS.DataTexture(new Uint8Array(PATCH_SIZE * PATCH_SIZE * 4), PATCH_SIZE, PATCH_SIZE);
  Object.assign(picture, { magFilter: MATHS.LinearFilter, minFilter: MATHS.LinearFilter });
  const made = { picture, gain: uniform(1) };
  patchPictures.set(name, made);
  return made;
}
/** Meshes that came on the stage show their own patterns from now on. */
export function wearPatches(content: MATHS.Object3D): void {
  content.traverse((node) => {
    if (!(node instanceof MATHS.Mesh)) return;
    const { patches } = node.geometry.userData as { patches?: Patches };
    const { patches: name } = (node.material as MATHS.Material).userData as { patches?: string };
    if (!patches || name === undefined) return;
    const { picture, gain } = patchPicture(name);
    gain.value = patches.gain;
    picture.image.data = patches.pixels;
    picture.needsUpdate = true;
  });
}
function patchTint(name: string) {
  const at = uv(1);
  const { picture, gain } = patchPicture(name);
  const found = pictureAt(picture, at).rgb;
  // Neighbours in the picture are not neighbours on the object, so it has no smaller copies. From far away the corners take over.
  const points = max(fwidth(at).x, fwidth(at).y).mul(PATCH_SIZE);
  return mix(found.mul(found).mul(gain.mul(PATCH_RANGE)), vertexColor().rgb, smoothstep(2, 6, points));
}

const plainColor = ({ laid }: SurfaceInfo) => (laid ? laidNodes(laid).color : materialColor);
/** The drawing in squares of `side` metres. Each takes the mean colour of its place, and far away the usual small copies. */
function squares({ map }: SurfaceMaterial, side: number, metres: number) {
  const place = uv().div(side);
  const width = (map!.image as { width: number }).width;
  const found = pictureAt(map!, place.floor().add(0.5).mul(side / metres));
  return { node: found, color: found.level(max(log2(fwidth(uv()).length().div(metres).mul(width)), Math.log2(Math.max((side / metres) * width, 1)))) };
}
/** Corners go to the nearest line of a coarse screen. */
function shaking(lines: number) {
  const at = cameraProjectionMatrix.mul(vec4(positionView, 1));
  const grid = vec2(screenSize.x.div(screenSize.y).mul(lines / 2), lines / 2);
  return vec4(at.xy.div(at.w).mul(grid).round().div(grid).mul(at.w), at.zw);
}

/** Flames, water and glass come after everything solid, and hide nothing from the depth. */
function seeThrough(material: SurfaceMaterial, info: SurfaceInfo, water: MATHS.Node<"float"> | undefined): void {
  if (!info.burns && info.clear === 0) return;
  // The corners of water are numbers and no tint.
  if (water) material.vertexColors = false;
  Object.assign(material, { transparent: true, depthWrite: false, opacityNode: water ?? (info.burns ? flameOpacity(info.burns === "evenly") : glassOpacity(info.clear, info.color)) });
}

/** The colour of a surface with its style and its theme, and with the pattern of its mesh. */
function colourOf(material: SurfaceMaterial, info: SurfaceInfo, { style, theme }: Pick<SurfaceLook, "style" | "theme">, water: MATHS.Node<"vec3"> | undefined) {
  const pixels = info.pixel && material.map ? squares(material, info.pixel, info.metres) : null;
  if (pixels) material.userData.pixels = pixels.node;
  if (style.shakes) material.vertexNode = shaking(style.shakes);
  const themed = mix(water ?? pixels?.color ?? plainColor(info), uniform(new MATHS.Color(theme.tint)), theme.tintAmount);
  const graded = saturation(themed, style.color.saturation);
  const tinted = mix(graded, uniform(new MATHS.Color(style.color.tint)), style.color.tintAmount);
  material.colorNode = tinted.mul(style.color.lightness);
  if (info.patches && (!style.color.plain || style.brush)) {
    material.vertexColors = false;
    material.userData.patches = info.patches;
    material.colorNode = tinted.mul(style.color.lightness).mul(patchTint(info.patches));
  }
  return tinted;
}

/** The material of a surface. Its pictures or others of its kind must be there already, see `setMaps`. */
export function surfaceMaterial(info: SurfaceInfo, style: Style, theme: Theme): SurfaceMaterial {
  const key = JSON.stringify([info, style, theme]);
  const cached = touch(materials, key);
  if (cached) return cached.material;

  const material = info.burns ? new MATHS.MeshBasicNodeMaterial() : createMaterial(style);
  material.name = info.name;
  if ("flatShading" in material) material.flatShading = style.faceted;
  material.side = info.doubleSided ? MATHS.DoubleSide : MATHS.FrontSide;
  material.userData.print = info.print;
  material.vertexColors = !style.color.plain;
  if (info.mapsKey) {
    const shown = pictures.get(info.mapsKey) ?? standIn(info.mapsKey, info.kind)!;
    pictures.set(info.mapsKey, shown);
    usePictures(material, shown);
  }
  else material.color.set(info.color);

  if (info.laid && style.texture) {
    const { own, relief, crisp, maxResolution } = style.texture;
    material.userData.laid = numbersOf(info.laid, info.color, own, relief, crisp ? maxResolution / info.metres : 0);
    material.userData.swatch = () => laidSwatch(info.laid!, info.color);
    material.normalNode = normalMap(laidNodes(info.laid).normal);
  }
  const water = flowOn(material, info);
  const tinted = colourOf(material, info, { style, theme }, water?.color);
  seeThrough(material, info, water?.opacity);
  if (info.strands) {
    material.side = MATHS.DoubleSide;
    material.colorNode = vec4(tinted.rgb.mul(style.color.lightness), 1);
    material.alphaTest = (CUT - HOLE) / (1 - HOLE);
    // Shadows ask `alphaTest`, so leaves only move their cut here. How much they cover comes with the light, below.
    material.opacityNode = info.strands === "leaves" ? leafShare().add(material.alphaTest - LEAST) : strandCover(info.metres);
    material.alphaToCoverage = true;
    // Soft edges have alpha below 1. It stays out of the picture, or the page would shine through.
    Object.assign(material, { blending: MATHS.CustomBlending, blendSrc: MATHS.OneFactor, blendDst: MATHS.ZeroFactor, blendSrcAlpha: MATHS.OneFactor, blendDstAlpha: MATHS.OneMinusSrcAlphaFactor });
    // Fur is one soft form, so both sides of a card take the light from the same direction.
    const own = materialNormal.mul(faceDirection);
    // From below one sees the far side of a leaf, and light comes through it. Turned away from the eye it would be black.
    material.normalNode = info.strands === "leaves" ? normalize(own.add(positionViewDirection.mul(max(float(LEAF_TO_EYE).sub(dot(own, positionViewDirection)), 0)))) : own;
  }
  // A leg or a horn darkens fur, but one bundle of hair does not cast a hard edge on the next: light goes through it.
  if (info.strands || info.furred) material.receivedShadowPositionNode = positionWorld.add(normalWorldGeometry.mul(SHADOW_DEPTH));
  const lit = info.strands === "leaves" ? vec4(output.rgb, leafCover(info.metres)) : output;
  material.outputNode = fadeable(info.name, style.tones && !info.burns ? toned(style.tones) : lit);

  materials.set(key, { material, mapsKey: info.mapsKey });
  looks.set(material, { info, style, theme });
  return material;
}

/** Paints and builds a surface at once, for the checks. The viewer paints in a worker instead. */
export function createSurface(spec: SurfaceSpec, style: Style, theme: Theme, sharpness: Sharpness): MATHS.Material {
  const info = describeSurface(spec, style, sharpness);
  if (info.mapsKey && style.texture && !touch(pictures, info.mapsKey)) {
    const maps = finish(paintMaps(spec.name, spec.color, spec.texture, style.wear, style.texture, mapsSize(style.texture, sharpness, spec.texture)));
    setMaps({ ...info, mapsKey: info.mapsKey }, maps, style.texture.crisp, true);
  }
  const material = surfaceMaterial(info, style, theme);
  specs.set(material, spec);
  return material;
}

const tried = new Set<string>();
/** The same for rules about the mesh. Each drawing is painted once, to see that it works, and then any picture will do, because nobody looks at it. */
export function borrowSurface(spec: SurfaceSpec, style: Style, theme: Theme, sharpness: Sharpness): MATHS.Material {
  const { pixel, draw, relief } = spec.texture;
  const drawing = [spec.name, pixel, draw, relief].join(" ");
  const info = describeSurface(spec, style, sharpness);
  const any = [...pictures.values()].find(({ borrowed }) => !borrowed);
  if (info.mapsKey && (!tried.has(drawing) || !any)) {
    tried.add(drawing);
    return createSurface(spec, style, theme, sharpness);
  }
  if (info.mapsKey && !pictures.has(info.mapsKey)) pictures.set(info.mapsKey, { ...any!, final: false, borrowed: true });
  const material = surfaceMaterial(info, style, theme);
  specs.set(material, spec);
  return material;
}

export function surfaceSpec(material: MATHS.Material): SurfaceSpec | undefined {
  return specs.get(material);
}

/** Unused surfaces stay ready up to these limits, so a style or theme that was open before comes back at once. */
const KEPT_MATERIALS = 60;
const KEPT_BYTES = 300e6;

function bytesOf({ map, normalMap, borrowed }: Pictures): number {
  if (borrowed) return 0;
  // Four bytes per pixel, and a third more for the smaller copies that the GPU keeps.
  return (map.image as { width: number }).width ** 2 * 4 * (4 / 3) * (normalMap ? 2 : 1);
}

/** Frees the oldest surfaces that the given object does not use. */
export function releaseSurfaces(inUse: MATHS.Object3D): void {
  const used = new Set<MATHS.Material>();
  inUse.traverse((node) => {
    if (node instanceof MATHS.Mesh) used.add(node.material as MATHS.Material);
  });
  let spare = materials.size - KEPT_MATERIALS;
  for (const [key, { material }] of materials) {
    if (spare <= 0) break;
    if (used.has(material)) continue;
    material.dispose();
    materials.delete(key);
    spare--;
  }
  // A material can also show a picture that belongs to another entry.
  const usedMaps = new Set([...materials.values()].filter(({ material }) => used.has(material)).map(({ mapsKey }) => mapsKey && pictures.get(mapsKey)?.map));
  let bytes = [...pictures.values()].reduce((sum, entry) => sum + bytesOf(entry), 0);
  for (const [mapsKey, entry] of pictures) {
    if (bytes <= KEPT_BYTES) break;
    if (usedMaps.has(entry.map)) continue;
    bytes -= bytesOf(entry);
    discard(entry);
    pictures.delete(mapsKey);
    for (const [key, { material, mapsKey: owned }] of materials) {
      if (owned !== mapsKey) continue;
      material.dispose();
      materials.delete(key);
    }
  }
}

export interface Sample {
  name: string;
  picture: CanvasImageSource;
}
/** Every surface of an object once, with the picture that it shows now. */
export function samplesOf(object: MATHS.Object3D): Sample[] {
  const found = new Map<string, Sample>();
  object.traverse((node) => {
    if (!(node instanceof MATHS.Mesh)) return;
    const { name, map, userData } = node.material as MATHS.MeshStandardNodeMaterial;
    const picture = (map?.image ?? userData.swatch?.()) as CanvasImageSource | undefined;
    if (picture && name && !found.has(name)) found.set(name, { name, picture });
  });
  return [...found.values()];
}
