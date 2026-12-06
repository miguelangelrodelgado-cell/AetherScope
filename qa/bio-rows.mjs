// QA ONLY (0.23): runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const [w='390',h='844',out='bio-rows'] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h }, isMobile: +w<861, hasTouch: +w<861 });
await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 1; });
await p.click('.intro-start'); await p.waitForTimeout(2000);
await p.click(`${+w<861?'.app-nav-bottom':'.app-nav-top'} >> role=button[name=/Biodiv/]`);
await p.waitForSelector('.eco-card:not(.is-loading)'); await p.waitForTimeout(1500);
await p.evaluate(() => { const el = document.querySelector('.eco-results-title'); window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 70, behavior: 'instant' }); }); await p.waitForTimeout(500);
await p.screenshot({ path: `out/${out}.png` });
await b.close();
