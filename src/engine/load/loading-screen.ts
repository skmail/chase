/** The colour behind the lines, as in index.html. */
const DARK = '#10150f';

/** Drives the loading screen that index.html already shows. Its look is in index.html, so it paints before any script runs. */
export class LoadingScreen {
  private readonly root = document.querySelector<HTMLElement>('#loading')!;
  private readonly bar = this.root.querySelector<HTMLElement>('[role="progressbar"]')!;
  private readonly label = this.root.querySelector<HTMLElement>('p')!;
  private readonly percent = this.root.querySelector<HTMLElement>('#percent')!;
  private readonly button = this.root.querySelector<HTMLButtonElement>('button')!;
  private fraction = 0;

  progress(fraction: number, current: string): void {
    fraction = this.fraction = Math.max(fraction, this.fraction);
    this.bar.style.setProperty('--done', String(fraction));
    const percent = Math.round(fraction * 100);
    this.bar.setAttribute('aria-valuenow', String(percent));
    this.percent.textContent = `${percent} %`;
    if (current) this.label.textContent = current;
  }

  /** The game shows a picture that lives while the rest is made: the screen opens, and only its lines stay at the bottom. */
  open(): void {
    this.root.dataset.open = 'true';
    this.root.animate({ backgroundColor: [DARK, 'transparent'] }, { duration: 1600, easing: 'ease-in-out', fill: 'forwards' });
  }
  /** Shows the button in place of the bar, and waits for the player. */
  async start(): Promise<void> {
    this.root.dataset.ready = 'true';
    this.button.animate({ opacity: [0, 1] }, { duration: 500, easing: 'ease-out' });
    this.button.focus({ preventScroll: true });
    await new Promise((resolve) => { this.button.addEventListener('click', resolve, { once: true }); });
    this.button.disabled = true;
    this.button.animate({ opacity: [1, 0] }, { duration: 300, easing: 'ease-out', fill: 'forwards' });
  }

  /** Goes dark again. After it the game can change its picture, and `hide` shows it. */
  async close(): Promise<void> {
    await this.root.animate({ backgroundColor: ['transparent', DARK] }, { duration: 700, easing: 'ease-in', fill: 'forwards' }).finished;
  }

  /** Call it after the first real frame is on the canvas, never before. */
  hide(): void {
    const fade = this.root.animate({ opacity: [1, 0] }, { duration: 400, easing: 'ease-out', fill: 'forwards' });
    this.root.style.pointerEvents = 'none';
    fade.addEventListener('finish', () => this.root.remove());
  }

  /** A game that stopped must say so, in the load and after it. A bar that stops looks like a slow load. */
  fail(message: string): void {
    for (const fade of this.root.getAnimations()) fade.cancel();
    if (!this.root.isConnected) document.body.append(this.root);
    this.root.dataset.failed = 'true';
    this.bar.hidden = true;
    this.label.setAttribute('role', 'alert');
    this.label.textContent = message;
  }
}
