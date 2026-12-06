// QA ONLY: runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const target = process.argv[2] || 'out';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(`file:///home/claude/tools/${target}/index.html`);
await p.evaluate(() => { window.__FIXTURE_DELAY__ = 2; });
await p.click('.intro-start'); await p.waitForTimeout(2300);
await p.evaluate(() => { window.__FIXTURE_DELAY__ = 1000; window.__FIXTURE_DELAY_PHOTO__ = 15000; });
const t = Date.now();
await p.click('.app-nav-top >> role=button[name=/Biodiversidad/]');
const marks = {};
for (const n of [1, 12, 24]) { await p.waitForFunction(k => [...document.querySelectorAll('.eco-card')].filter(c => c.querySelector('.eco-card-title')).length >= k, n, { timeout: 300000 }); marks[n] = Date.now() - t; }
console.log(target, JSON.stringify({ 'primera tarjeta con texto (ms)': marks[1], '12 tarjetas': marks[12], '24 tarjetas': marks[24] }));
await b.close();
