// QA ONLY: runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch();
for (const lang of ['es', 'en']) for (const w of [1960, 1920, 1600, 1580, 1536, 1440, 1366, 1280, 1200, 1199, 1100, 1024, 900, 861]) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } });
  await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 2; });
  if (lang === 'en') await p.click('.intro-language >> text=EN');
  await p.click('.intro-start'); await p.waitForTimeout(1800);
  const r = await p.evaluate(() => { const nav = document.querySelector('.app-nav-top'); const tools = document.querySelector('.topbar-tools').getBoundingClientRect(); const lang = document.querySelector('.topbar .language-switch').getBoundingClientRect(); return { navScroll: nav.scrollWidth, navBox: Math.round(nav.getBoundingClientRect().width), toolsRight: Math.round(tools.right), langRight: Math.round(lang.right), mode: getComputedStyle(document.querySelector('.app-nav-top .nav-long')).display === 'none' ? (getComputedStyle(document.querySelector('.app-nav-top .nav-short')).display === 'none' ? 'icons' : 'short') : 'long' }; });
  console.log(lang, w, JSON.stringify(r), r.langRight > w || r.navScroll > r.navBox + 1 ? 'DESBORDA' : 'ok');
  await p.close();
}
await b.close();
