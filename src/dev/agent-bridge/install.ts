import { listen, listSessions, pickOwnSession, reply, sendMessage, SESSION_KEY } from './api.ts';
import { Panel } from './panel.ts';
import { CSS } from './styles.ts';
import type { Answer, GameAdapter, Push } from './types.ts';
import { Variants } from './variants.ts';

const NOTE_MS = 9000;

interface Action { label: string; run: () => void }

function button(label: string, run: () => void, pressed?: boolean): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  b.addEventListener('click', run);
  return b;
}

function box(root: ShadowRoot, name: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = name;
  root.append(el);
  return el;
}

function noteIn(notes: HTMLElement, title: string, text = '', action?: Action): void {
  const note = document.createElement('div');
  note.className = 'note';
  note.setAttribute('role', 'status');
  const head = document.createElement('strong');
  head.textContent = title;
  const body = document.createElement('span');
  body.textContent = text;
  const row = document.createElement('div');
  row.className = 'row';
  if (action) row.append(button(action.label, () => { note.remove(); action.run(); }));
  row.append(button('Dismiss', () => note.remove()));
  note.append(head, body, row);
  notes.prepend(note);
  if (!action) setTimeout(() => note.remove(), NOTE_MS);
}

function missing(part: string): never {
  throw new Error(`This game does not support it yet: add \`${part}\` to its GameAdapter (src/dev/agent-bridge/types.ts).`);
}

/** The bar with the live alternatives. Keep sends a message to the agent, which makes the choice permanent. */
function drawSets(bar: HTMLElement, variants: Variants, note: (title: string, text?: string) => void): void {
  const show = (id: string, entry: Parameters<Variants['show']>[1]) => variants.show(id, entry).catch((err: Error) => note('The variant failed', err.message));
  const keep = async (id: string, module: string) => {
    const session = pickOwnSession(await listSessions(), localStorage.getItem(SESSION_KEY));
    const message = `Keep variant ${module} of set "${id}". Put it into the real code of the game and delete the variant files of this set.`;
    note('Keep', await sendMessage({ message, sessionId: session?.id }));
  };
  bar.replaceChildren(...variants.list().map((set) => {
    const row = document.createElement('div');
    row.className = 'set';
    const { active } = set;
    row.append(set.id, button('Original', () => void show(set.id, null), !active));
    for (const entry of set.entries) row.append(button(entry.label, () => void show(set.id, entry), active === entry));
    if (active) row.append(button('Keep', () => void keep(set.id, active.module).catch((err: Error) => note('Not sent', err.message))));
    row.append(button('Close', () => variants.clear(set.id)));
    return row;
  }));
}

type Handler = (push: Push) => Promise<Answer> | Answer;

function handlers(game: GameAdapter, variants: Variants, note: (title: string, text?: string, action?: Action) => void): Record<string, Handler> {
  return {
    notify: (p) => { note(String(p.title), String(p.message ?? '')); return { result: 'Shown.' }; },
    screenshot: async () => ({ image: await (game.screenshot ?? (() => missing('screenshot')))(), result: `Variants on: ${variants.list().flatMap((s) => (s.active ? [s.active.label] : [])).join(', ') || 'none'}.` }),
    debug_info: () => ({ result: (game.debugInfo ?? (() => missing('debugInfo')))() }),
    focus: (p) => { (game.focus ?? (() => missing('focus')))(p as Parameters<NonNullable<GameAdapter['focus']>>[0]); return { result: 'Camera moved.' }; },
    clear: (p) => ({ result: `Cleared ${variants.clear(p.set as string | undefined)} set(s).` }),
    variant: async (p) => {
      const id = String(p.set);
      const before = variants.list().find((s) => s.id === id)?.active?.module;
      const entry = await variants.add(id, String(p.module), p.label as string | undefined);
      if (p.showNow || before === entry.module) {
        await variants.show(id, entry);
        return { result: `"${entry.label}" is on the screen.` };
      }
      note(`${entry.label} is ready`, String(p.message ?? ''), { label: 'Show it', run: () => void variants.show(id, entry).catch((err: Error) => note('The variant failed', err.message)) });
      return { result: `"${entry.label}" is loaded. The user has a button to show it.` };
    },
  };
}

/** Starts the bridge in a development build. `openKey` is a KeyboardEvent.key; without it, call `open()` from the game's own menu. */
export function installAgentBridge(game: GameAdapter, { openKey }: { openKey?: string } = {}): { open: () => void; dispose: () => void } {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;
  root.append(style);
  document.body.append(host);
  const notes = box(root, 'notes');
  const bar = box(root, 'sets');
  const note = (title: string, text?: string, action?: Action) => noteIn(notes, title, text, action);
  const variants: Variants = new Variants(() => game.variantContext?.(), () => drawSets(bar, variants, note));
  const panel = new Panel(root, game);
  const table = handlers(game, variants, note);

  const stop = listen((push) => {
    // A hidden tab shows an old frame. The visible one answers.
    if (document.visibilityState === 'hidden') return;
    const run = async () => (table[push.type] ?? (() => missing(push.type)))(push);
    void run().then((a) => reply({ id: push.id, ok: true, ...a }), (err: Error) => reply({ id: push.id, ok: false, error: err.message }));
  });
  const onKey = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.closest('input,textarea,select,button,[contenteditable]');
    if (e.key !== openKey || e.repeat || typing || panel.isOpen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    void panel.open();
  };
  if (openKey) window.addEventListener('keydown', onKey, true);
  return {
    open: () => void panel.open(),
    dispose: () => { stop(); variants.clear(); panel.close(); window.removeEventListener('keydown', onKey, true); host.remove(); },
  };
}
