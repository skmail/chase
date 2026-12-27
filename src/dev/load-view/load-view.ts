import { watchWorkers, type WatchedWorker } from './watch-workers.ts';

/** A task that takes longer than this is marked. */
const SLOW_MS = 2000;
const REFRESH_MS = 200;

const CSS = `
:host{position:absolute;inset:0;overflow:auto;background:#17191c;color:#dfe2e5;font:14px/1.6 ui-monospace,Menlo,monospace;text-align:left;text-shadow:none}
main{box-sizing:border-box;max-width:1180px;margin:auto;padding:32px 24px;display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:8px 48px}
header{grid-column:1/-1;display:flex;justify-content:space-between;gap:24px}
.track{grid-column:1/-1;height:4px;margin-bottom:16px;background:#33373c}
.fill{height:100%;background:#8fb0ff;transform-origin:left;transform:scaleX(0)}
h2{margin:0 0 6px;font-size:14px;font-weight:600;color:#969ba1}
.row{display:grid;grid-template-columns:15ch 1fr 8ch 9ch;gap:12px;font-variant-numeric:tabular-nums}
.row>*{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.row :nth-child(n+3){text-align:right}
.idle,.name{color:#969ba1}.slow{color:#ffc27a}
pre{margin:0 0 16px;font:inherit;white-space:pre-wrap}
a{color:#8fb0ff}`;

const reports: (() => string)[] = [];
/** More text for the view, for example the stages of the load. */
export const addLoadReport = (report: () => string): void => { reports.push(report); };

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

function make(tag: string, className = '', text = ''): HTMLElement {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = text;
  return made;
}

function rowOf({ name, open, done, painting }: WatchedWorker): HTMLElement {
  const [task] = open.values();
  const took = task ? performance.now() - task.began : 0;
  const text = task?.label ?? (painting.size > 0 ? `paint sharp pictures of ${painting.size} objects` : 'idle');
  const row = make('div', 'row');
  row.append(make('span', 'name', name), make('span', task || painting.size > 0 ? '' : 'idle', text), make('span', took > SLOW_MS ? 'slow' : '', task ? seconds(took) : ''), make('span', 'name', `${done} done`));
  return row;
}

/**
 * The loading screen for a developer: what each worker does now, and the stages. It covers the screen of the player, goes with it, and
 * gives way when the load fails and to the button of the start. `?loading=player` shows the screen of the player. Call it before the first worker starts.
 */
export function showLoadView(): void {
  const query = new URLSearchParams(location.search);
  if (query.get('loading') === 'player') return;
  const screen = document.querySelector<HTMLElement>('#loading')!;
  const bar = screen.querySelector<HTMLElement>('[role="progressbar"]')!;
  const workers: WatchedWorker[] = [];
  const stopWatch = watchWorkers(workers);

  const host = make('div');
  const root = host.attachShadow({ mode: 'open' });
  const [style, main, header, track, fill, left, right, clock] = [make('style', '', CSS), make('main'), make('header'), make('div', 'track'), make('div', 'fill'), make('section'), make('section'), make('span')];
  const link = make('a', '', 'show the loading screen of the player') as HTMLAnchorElement;
  query.set('loading', 'player');
  link.href = `?${query}`;
  header.append(clock, link);
  track.append(fill);
  main.append(header, track, left, right);
  root.append(style, main);
  screen.append(host);

  const draw = (): void => {
    // The screen went, it now tells of a failure, or the player must press its button.
    if (!host.isConnected || screen.dataset.failed || screen.dataset.ready) {
      clearInterval(timer);
      stopWatch();
      host.remove();
      return;
    }
    const done = Number(bar.style.getPropertyValue('--done') || 0);
    fill.style.transform = `scaleX(${done})`;
    clock.textContent = `${Math.round(done * 100)} %   ${seconds(performance.now())}   ${workers.filter(({ open, painting }) => open.size + painting.size > 0).length} of ${workers.length} workers busy`;
    left.replaceChildren(make('h2', '', 'Workers'), ...workers.map(rowOf));
    right.replaceChildren(...reports.map((report) => make('pre', '', report())));
  };
  const timer = setInterval(draw, REFRESH_MS);
  draw();
}
