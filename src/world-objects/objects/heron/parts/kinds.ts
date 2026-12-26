/** The colours of real kinds, in the order of `FIELDS`. */
export const FIELDS = ["body", "coverts", "wrist", "flight", "under", "tail", "breast", "belly", "neck", "foreneck", "crown", "cheek", "streak", "plume", "mark", "eye", "face", "bill", "tip", "leg", "joint", "claw"] as const;
export type Field = (typeof FIELDS)[number];
type Coat = Readonly<Record<Field, string>>;
const coat = (...hex: readonly string[]) => Object.fromEntries(FIELDS.map((name, i) => [name, hex[i]!])) as Coat;

export const COATS = {
  egret: coat("#ecebe6", "#ecebe6", "#ecebe6", "#e9e8e3", "#e6e5e0", "#ebeae5", "#eeede8", "#eceae4", "#eeede8", "#efeee9", "#eeede8", "#efeee9", "#e4e2da", "#f0efea", "#d9d7cf", "#e3c860", "#c3bd6c", "#d9a23a", "#c98d34", "#2b2a29", "#302f2d", "#1f1e1d"),
  heron: coat("#868c93", "#8d939a", "#2b2e34", "#33373e", "#787e86", "#7c828a", "#dcdad5", "#d9d7d2", "#b9b7b4", "#e6e4df", "#e9e7e2", "#e9e7e2", "#24262b", "#bfc2c5", "#a4a9ae", "#e0b93c", "#b7a552", "#c99a3e", "#b98a3a", "#7c705a", "#7f735c", "#3a3631"),
  stork: coat("#eae8e2", "#eae8e2", "#eae8e2", "#212024", "#dedcd6", "#e9e7e1", "#eceae4", "#e9e7e1", "#eceae4", "#edebe5", "#eceae4", "#eceae4", "#e2dfd7", "#efede7", "#d6d3ca", "#2a211c", "#2b2728", "#a82b2a", "#a52b2b", "#a5322b", "#9c3029", "#5a2a22"),
  crane: coat("#8b8a88", "#8f8e8b", "#8f8e8b", "#3b3a3c", "#7e7d7b", "#6f6e6d", "#8f8e8b", "#8a8987", "#dcdad5", "#2e2d2f", "#2f2d2f", "#d9d7d1", "#2c2b2d", "#5b5a5a", "#a3a19d", "#b3502a", "#a23a30", "#8c8670", "#77715f", "#37353a", "#3a383c", "#242327"),
  flamingo: coat("#e8b9ab", "#dd8877", "#d4705f", "#26201f", "#cf5f50", "#e6b1a3", "#ebc2b5", "#eabfb2", "#e9b9ab", "#ebc0b3", "#e8b5a7", "#ebc0b3", "#e3a797", "#e09a8a", "#d99a8b", "#e2cf8c", "#e6c3b8", "#dfa396", "#1f1b1b", "#d98c82", "#c95f56", "#5f4540"),
  night: coat("#2b2f37", "#8f959b", "#8f959b", "#6f757c", "#a5a9ad", "#7f858b", "#dddbd5", "#e0ded8", "#c3c4c3", "#e4e2dc", "#20242b", "#e4e2dc", "#20242b", "#efede8", "#a5aaae", "#a3322a", "#5e6a5f", "#26272a", "#26272a", "#c9a64a", "#c2a04a", "#3a352c"),
  spoonbill: coat("#ebe9e2", "#ebe9e2", "#ebe9e2", "#e7e5de", "#e4e2db", "#e9e7e0", "#e8d5a6", "#ebe9e2", "#ebe9e2", "#ebe8df", "#ebe9e2", "#ebe9e2", "#e6d6a4", "#ead9ab", "#d8d5cb", "#94392b", "#d9b557", "#2c2b2b", "#d6a63c", "#262525", "#2a2928", "#1b1a1a"),
  ibis: coat("#e9e6dd", "#e9e6dd", "#e9e6dd", "#dedbd1", "#e2dfd5", "#e6e3da", "#e9e6dd", "#e6e3da", "#26252a", "#28272b", "#222126", "#26252a", "#222126", "#1f2026", "#d3cfc3", "#3b241b", "#2a282c", "#26252a", "#2a282c", "#28262a", "#2c2a2e", "#19181b"),
  marabou: coat("#474c50", "#50565a", "#6b7275", "#34383c", "#5c6063", "#3b3f43", "#e4e1da", "#e2dfd8", "#c79a86", "#cfa590", "#a8796a", "#c4917d", "#7b5148", "#e8e5df", "#5f6568", "#3b2a22", "#c4917d", "#b3a184", "#a39175", "#8d8a86", "#85827e", "#3d3a38"),
} as const;
