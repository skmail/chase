// What the browser says while the game loads: node scratch/console.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage();
page.on('console', (one) => console.log(one.text().slice(0, 900)));
page.on('pageerror', (error) => console.log(error.message));
await page.goto('http://localhost:5181/');
await page.waitForTimeout(6000);
await browser.close();
