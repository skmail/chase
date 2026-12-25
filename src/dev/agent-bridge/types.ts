/** What the bridge needs from the game. The game implements it; the bridge knows no engine. Each missing part is reported to the agent. */
export interface GameAdapter {
  /** Renders one frame and returns it as a JPEG or PNG data URL. Draw and read in the same task: a GPU canvas can be empty after it. */
  screenshot?: () => Promise<string> | string;
  /** Text report: scene, seed, camera, object at the centre of the view with its source file, frame times, recent errors. */
  debugInfo?: () => string;
  /** Moves the camera. Throws when the object does not exist. */
  focus?: (to: { object?: string; lookAt?: number[]; position?: number[] }) => void;
  /** Stops and starts the simulation while the message panel is open. */
  pause?: (paused: boolean) => void;
  /** What a variant gets in `apply`. */
  variantContext?: () => unknown;
}

/** A file in src/dev/variants/ exports `variant` of this type. `apply` changes the running game and returns the undo. */
export interface Variant<Context = unknown> {
  label: string;
  apply: (context: Context) => (() => void) | Promise<() => void>;
}

export interface Push {
  id: string;
  type: string;
  [field: string]: unknown;
}

export interface Session {
  id: string;
  agent: 'claude' | 'antigravity' | 'codex';
  name: string;
  busy: boolean;
  sameProject: boolean;
}

export interface Answer {
  result: string;
  image?: string;
}
