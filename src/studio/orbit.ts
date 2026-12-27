import type { Camera } from '../engine/camera/camera.ts';

/** Radians for each pixel of a drag, and the part of a distance for each step of a wheel. */
const DRAG = 0.0062;
const WHEEL = 0.0014;
const LOW = -0.35;
const HIGH = 1.35;
/** Nearest and farthest, in parts of the distance at which the whole object fills the picture. */
const ZOOM = { near: 0.16, far: 2.6 } as const;
/** Radians in a second in which the object turns by itself, until somebody takes it. */
const TURNS = 0.1;
/** How fast the camera comes after the hand. */
const SOFT = 9;
const START = { aside: 0.95, up: 0.16 } as const;

/** The hand of the visitor: a drag turns around the object, a wheel or two fingers go near. */
export class Orbit {
  private readonly wish = { aside: START.aside, up: START.up as number, zoom: 1 };
  private readonly now = { aside: START.aside, up: START.up as number, zoom: 1, fit: 1 };
  private isFree = true;
  private readonly fingers = new Map<number, [x: number, y: number]>();

  constructor(canvas: HTMLCanvasElement) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', ({ pointerId, clientX, clientY }) => {
      canvas.setPointerCapture(pointerId);
      this.fingers.set(pointerId, [clientX, clientY]);
      this.isFree = false;
    });
    canvas.addEventListener('pointermove', ({ pointerId, clientX, clientY }) => { this.drag(pointerId, clientX, clientY); });
    for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, ({ pointerId }) => { this.fingers.delete(pointerId); });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.zoom(Math.exp(event.deltaY * (event.deltaMode === 1 ? 20 : 1) * (event.ctrlKey ? 6 : 1) * WHEEL));
    }, { passive: false });
  }

  private drag(id: number, x: number, y: number): void {
    const last = this.fingers.get(id);
    if (!last) return;
    const { wish, fingers } = this;
    const wide = (): number => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const before = fingers.size === 2 ? wide() : 0;
    fingers.set(id, [x, y]);
    if (before > 0) this.zoom(before / Math.max(wide(), 1));
    const share = 1 / fingers.size;
    wish.aside -= (x - last[0]) * DRAG * share;
    wish.up = Math.min(Math.max(wish.up + (y - last[1]) * DRAG * share, LOW), HIGH);
  }
  private zoom(by: number): void { this.wish.zoom = Math.min(Math.max(this.wish.zoom * by, ZOOM.near), ZOOM.far); }

  /** For another object: it begins in front of it. */
  reset(fit: number): void {
    Object.assign(this.wish, { ...START, zoom: 1 });
    Object.assign(this.now, { ...START, zoom: 1, fit });
    this.isFree = true;
  }

  /** Puts the camera around a place. `turned`: radians that the object itself has turned. `fit`: metres at which all of it is seen. */
  aim(camera: Camera, seconds: number, { middle: [x, y, z], turned, fit }: { middle: readonly [number, number, number]; turned: number; fit: number }): number {
    const { wish, now } = this;
    if (this.isFree) wish.aside += TURNS * seconds;
    const share = 1 - Math.exp(-seconds * SOFT);
    now.aside += (wish.aside - now.aside) * share;
    now.up += (wish.up - now.up) * share;
    now.zoom += (wish.zoom - now.zoom) * share;
    now.fit += (fit - now.fit) * share * 0.5;
    const away = now.fit * now.zoom;
    const [aside, flat] = [now.aside + turned, Math.cos(now.up) * away];
    camera.position[0] = x + Math.sin(aside) * flat;
    // From below one sees a crown, but never the inside of the ground.
    camera.position[1] = Math.max(y + Math.sin(now.up) * away, 0.03 + away * 0.03);
    camera.position[2] = z + Math.cos(aside) * flat;
    camera.lookAt([x, y, z]);
    return away;
  }
}
