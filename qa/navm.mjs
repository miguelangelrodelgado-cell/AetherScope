// QA ONLY: runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch();
for (const [w,h] of [[360,780],[390,844],[480,900],[579,900],[580,900],[768,1024],[844,390]]) for (const lang of ['es','en']) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await p.goto('file:///home/claude/tools/out/index.html'); if (lang==='en') await p.click('.intro-language >> text=EN'); await p.click('.intro-start'); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const items = [...document.querySelectorAll('.app-nav-bottom .app-nav-item')]; const nav = document.querySelector('.app-nav-bottom').getBoundingClientRect(); return { navH: Math.round(nav.height), rows: new Set(items.map(i => Math.round(i.getBoundingClientRect().top))).size, labels: items.map(i => [...i.querySelectorAll('span')].find(s => getComputedStyle(s).display !== 'none')?.textContent).join('|'), clipped: items.filter(i => { const s = [...i.querySelectorAll('span')].find(s => getComputedStyle(s).display !== 'none'); return s && s.scrollWidth > s.clientWidth + 1; }).length }; });
  console.log(w, h, lang, JSON.stringify(r));
  if (lang === 'es' && w <= 390) await p.screenshot({ path: `out/nav-${w}.png`, clip: { x: 0, y: h - 80, width: w, height: 80 } });
  await p.close();
}
await b.close();
