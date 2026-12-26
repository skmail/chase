import type { Wish } from './chase/hand.ts';

/** The keys: WASD and the arrows, and space for a leap. */
const KEYS: Record<string, { of: 'aside' | 'ahead'; to: 1 | -1 }> = {
  KeyA: { of: 'aside', to: -1 }, ArrowLeft: { of: 'aside', to: -1 }, KeyD: { of: 'aside', to: 1 }, ArrowRight: { of: 'aside', to: 1 },
  KeyW: { of: 'ahead', to: 1 }, ArrowUp: { of: 'ahead', to: 1 }, KeyS: { of: 'ahead', to: -1 }, ArrowDown: { of: 'ahead', to: -1 },
};

/** Gives the keys that are held to the lion. */
export function listenToKeys(wish: Wish): void {
  const held = new Set<string>();
  const tell = () => {
    wish.aside = wish.ahead = 0;
    for (const code of held) wish[KEYS[code].of] += KEYS[code].to;
    wish.aside = Math.sign(wish.aside);
    wish.ahead = Math.sign(wish.ahead);
  };
  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'Space') wish.leap ||= !event.repeat;
    else if (event.code in KEYS) held.add(event.code);
    else return;
    // The page must not scroll.
    event.preventDefault();
    tell();
  });
  addEventListener('keyup', ({ code }) => { if (held.delete(code)) tell(); });
  // A key that goes up in another window is never heard here.
  addEventListener('blur', () => { held.clear(); tell(); });
}
