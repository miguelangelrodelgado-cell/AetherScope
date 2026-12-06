// QA ONLY (0.23): runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch();
for (const [w,h] of [[360,780],[390,844],[768,1024],[844,390],[900,700],[1024,700]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: w < 861, hasTouch: w < 861 });
  await p.goto('file:///home/claude/tools/out/index.html'); await p.click('.intro-start'); await p.waitForTimeout(1500);
  const res = [];
  for (const id of ['globe', 'biodiversity', 'ecolab', 'news']) {
    await p.evaluate(i => { const btn = [...document.querySelectorAll('.app-nav-item')].filter(b => b.offsetParent)[['globe','predictions','simulation','agriculture','biodiversity','ecolab','news'].indexOf(i)]; btn.click(); }, id); await p.waitForTimeout(500);
    res.push(id + ':' + JSON.stringify(await p.evaluate(() => { const r = s => document.querySelector(s)?.getBoundingClientRect(); const brand = r('.topbar-brand'), tools = r('.topbar-tools'), lang = r('.topbar .language-switch'); return { overlap: Math.round(brand.right - tools.left), langOut: Math.round(lang.right - innerWidth), label: document.querySelector('.topbar-section')?.textContent ?? null }; })));
  }
  console.log(w, h, res.join('  '));
  if (w === 390) { await p.screenshot({ path: 'out/top-390.png', clip: { x: 0, y: 0, width: w, height: 60 } }); }
  await p.close();
}
await b.close();
