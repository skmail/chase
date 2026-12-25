import { listSessions, listSkills, openSession, pickSession, sendMessage } from './api.ts';
import { PANEL } from './styles.ts';
import type { GameAdapter } from './types.ts';

const SESSION_KEY = 'agentBridge.session';

/** The message panel: the user writes to an agent from inside the game, with the current picture and debug report. */
export class Panel {
  private readonly el = document.createElement('div');
  private shot = '';

  constructor(root: ShadowRoot, private readonly game: GameAdapter) {
    this.el.className = 'panel';
    this.el.hidden = true;
    this.el.innerHTML = PANEL;
    root.append(this.el);
    this.get('.close').addEventListener('click', () => this.close());
    this.get('.send').addEventListener('click', () => void this.send());
    this.get('.session').addEventListener('change', () => void this.loadSkills());
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-agent]')) b.addEventListener('click', () => void this.start(b.dataset.agent ?? ''));
    // The game must not hear what the user types here.
    for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'wheel']) this.el.addEventListener(type, (e) => e.stopPropagation());
    this.el.addEventListener('keydown', (e) => this.onKey(e));
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  async open(): Promise<void> {
    if (this.isOpen) return;
    document.exitPointerLock?.();
    this.el.hidden = false;
    this.game.pause?.(true);
    this.get<HTMLTextAreaElement>('.message').focus();
    this.get<HTMLTextAreaElement>('.debug').value = this.game.debugInfo?.() ?? '';
    await Promise.all([this.capture(), this.loadSessions()]).catch((err: Error) => this.say(err.message));
  }

  close(): void {
    if (!this.isOpen) return;
    this.el.hidden = true;
    this.game.pause?.(false);
  }

  private get<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.el.querySelector<T>(selector)!;
  }

  private checked(selector: string): boolean {
    return this.get<HTMLInputElement>(selector).checked;
  }

  private say(text: string): void {
    this.get('.status').textContent = text;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') this.close();
    const inMessage = e.target === this.get('.message');
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !inMessage) return;
    e.preventDefault();
    void this.send();
  }

  private async capture(): Promise<void> {
    this.shot = (await this.game.screenshot?.()) ?? '';
    const img = this.get<HTMLImageElement>('.shot');
    img.hidden = !this.shot;
    if (this.shot) img.src = this.shot;
  }

  private async loadSessions(): Promise<void> {
    const sessions = await listSessions();
    const chosen = pickSession(sessions, localStorage.getItem(SESSION_KEY));
    this.get('[data-new]').hidden = sessions.length > 0;
    this.get('.session').replaceChildren(...sessions.map((s) => new Option(`${s.agent}: ${s.name}${s.busy ? ' (busy)' : ''}${s.sameProject ? '' : ' (other project)'}`, s.id, false, s === chosen)));
    await this.loadSkills();
  }

  private async loadSkills(): Promise<void> {
    const session = this.get<HTMLSelectElement>('.session').value;
    const skills = session ? await listSkills(session) : [];
    this.get('.skill').replaceChildren(new Option('No skill', ''), ...skills.map((s) => new Option(s.name, s.name)));
  }

  private async start(agent: string): Promise<void> {
    try {
      await openSession(agent);
      this.say('The agent starts in a new terminal tab. Open this panel again when it is ready.');
    } catch (err) {
      this.say((err as Error).message);
    }
  }

  private async send(): Promise<void> {
    const message = this.get<HTMLTextAreaElement>('.message');
    const sessionId = this.get<HTMLSelectElement>('.session').value;
    try {
      const said = await sendMessage({
        message: message.value,
        sessionId: sessionId || undefined,
        skill: this.get<HTMLSelectElement>('.skill').value || undefined,
        screenshot: this.checked('.with-shot') ? this.shot : undefined,
        debug: this.checked('.with-debug') ? this.get<HTMLTextAreaElement>('.debug').value : undefined,
        visualTests: this.checked('.visual'),
      });
      if (sessionId) localStorage.setItem(SESSION_KEY, sessionId);
      message.value = '';
      this.say(said);
      if (sessionId) this.close();
    } catch (err) {
      this.say((err as Error).message);
    }
  }
}
