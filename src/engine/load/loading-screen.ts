/** Seconds after which a load is a long one, and the part that must be done before the rest can be guessed. */
const LONG = 5;
const SURE = 0.12;

/** Drives the loading screen that index.html already shows. Its look is in index.html, so it paints before any script runs. */
export class LoadingScreen {
  private readonly root = document.querySelector<HTMLElement>('#loading')!;
  private readonly bar = this.root.querySelector<HTMLElement>('[role="progressbar"]')!;
  private readonly label = this.root.querySelector<HTMLElement>('p')!;
  private readonly percent = this.root.querySelector<HTMLElement>('#percent')!;
  private readonly time = this.root.querySelector<HTMLElement>('#time')!;
  private readonly note = this.root.querySelector<HTMLElement>('#note')!;
  private readonly begun = performance.now();
  private fraction = 0;
  /** The time goes on also while one long step runs. */
  private readonly clock = setInterval(() => this.tell(), 1000);

  progress(fraction: number, current: string): void {
    this.fraction = fraction;
    this.bar.style.setProperty('--done', String(fraction));
    const percent = Math.round(fraction * 100);
    this.bar.setAttribute('aria-valuenow', String(percent));
    this.percent.textContent = `${percent} %`;
    if (current) this.label.textContent = current;
  }

  /** A short load needs no words. A long one says why it is long, and how long it still takes at the speed up to now. */
  private tell(): void {
    const passed = (performance.now() - this.begun) / 1000;
    if (passed < LONG) return;
    this.note.hidden = false;
    if (this.fraction < SURE) return;
    const left = (passed / this.fraction) * (1 - this.fraction);
    this.time.textContent = left < 60 ? 'less than a minute left' : `about ${Math.ceil(left / 60)} minutes left`;
  }

  /** Call it after the first real frame is on the canvas, never before. */
  hide(): void {
    clearInterval(this.clock);
    const fade = this.root.animate({ opacity: [1, 0] }, { duration: 400, easing: 'ease-out', fill: 'forwards' });
    this.root.style.pointerEvents = 'none';
    fade.addEventListener('finish', () => this.root.remove());
  }

  /** A game that stopped must say so, in the load and after it. A bar that stops looks like a slow load. */
  fail(message: string): void {
    clearInterval(this.clock);
    for (const fade of this.root.getAnimations()) fade.cancel();
    if (!this.root.isConnected) document.body.append(this.root);
    this.root.dataset.failed = 'true';
    this.bar.hidden = true;
    this.label.setAttribute('role', 'alert');
    this.label.textContent = message;
  }
}
