// What a crew of the workshop needs for everything before the start: node scratch/crew.mjs hands,painters,packers,painting [more crews]   (LEAVE=land-clay,...: without these. SMALL=lion,... or all: these only with small pictures. LOG=1: when each one is ready)
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
for (const crew of process.argv.slice(2)) {
  const device = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-'));
  const browser = await chromium.launchPersistentContext(device, { channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
  const page = await browser.newPage();
  const usage = () => {
    const rows = execSync('ps -axo pid=,ppid=,rss=,time=,command=', { maxBuffer: 2 ** 26 }).toString().split('\n').map((row) => row.trim().split(/\s+/));
    const root = rows.find((row) => row.join(' ').includes(device) && !row.join(' ').includes('--type='))[0];
    const own = rows.filter((row) => row[1] === root && row.join(' ').includes('--type=renderer'));
    return { cpu: own.reduce((sum, row) => sum + row[3].split(':').reduce((all, part) => all * 60 + Number(part), 0), 0), page: Math.max(...own.map((row) => row[2] / 1024)) };
  };
  page.on('console', (m) => { if (m.type() === 'log') console.log(m.text()); });
  await page.goto('http://localhost:5181/package.json');
  let most = 0;
  const peak = setInterval(() => { most = Math.max(most, usage().page); }, 500);
  const before = usage().cpu;
  const seconds = await page.evaluate(async ({ crew, leave, small, log }) => {
    const [{ CATALOGUE }, { Workshop }, { FIRST_OBJECTS, FILM_NEEDS }] = await Promise.all(['objects/catalogue', 'objects/build/workshop', 'world/needs'].map((name) => import(`/src/game/${name}.ts`)));
    const isSharp = (id) => FILM_NEEDS.includes(id) && small !== 'all' && !small.split(',').includes(id);
    const [hands, painters, packers, painting] = crew;
    const [start, times] = [performance.now(), []];
    const workshop = new Workshop({ hands, painters, packers, painting });
    const ids = FIRST_OBJECTS.filter((id) => !leave.includes(id)).sort((a, b) => isSharp(b) - isSharp(a));
    await Promise.all(ids.map(async (id) => { const { first, sharp } = workshop.make(CATALOGUE.find((one) => one.id === id), isSharp(id) ? 'urgent' : 'normal'); await (isSharp(id) ? sharp : first); times.push(`${id} ${((performance.now() - start) / 1000).toFixed(1)}`); }));
    workshop.close();
    if (log) console.log(times.join(', '));
    return (performance.now() - start) / 1000;
  }, { crew: crew.split(',').map(Number), leave: (process.env.LEAVE ?? '').split(','), small: process.env.SMALL ?? '', log: process.env.LOG });
  clearInterval(peak);
  console.log(`crew ${crew}: ${seconds.toFixed(1)} s, ${(usage().cpu - before).toFixed(0)} s of the processor, page at most ${most.toFixed(0)} MB, load ${os.loadavg()[0].toFixed(0)}`);
  await browser.close();
  fs.rmSync(device, { recursive: true, force: true });
}
