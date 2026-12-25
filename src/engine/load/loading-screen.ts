/** Drives the loading screen that index.html already shows. Its look is in index.html, so it paints before any script runs. */
export class LoadingScreen {
  private readonly root = document.querySelector<HTMLElement>('#loading')!;
  private readonly bar = this.root.querySelector<HTMLElement>('[role="progressbar"]')!;
  private readonly label = this.root.querySelector<HTMLElement>('p')!;

  progress(fraction: number, current: string): void {
    this.bar.style.setProperty('--done', String(fraction));
    this.bar.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
    if (current) this.label.textContent = current;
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
