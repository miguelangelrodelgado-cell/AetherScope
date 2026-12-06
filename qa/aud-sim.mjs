// QA ONLY (0.23): runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const [w='390',h='844'] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h }, isMobile: true, hasTouch: true });
await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 1; });
await p.click('.intro-start'); await p.waitForTimeout(2000);
await p.click('.app-nav-bottom >> role=button[name=/Simulación/]'); await p.waitForTimeout(1200);
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
await p.screenshot({ path: 'out/aud-sim.png' });
console.log(await p.evaluate(() => {
  const pts = [[100, 150], [195, 250], [300, 300], [60, 400]];
  return pts.map(([x, y]) => { const stack = document.elementsFromPoint(x, y).slice(0, 6).map(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} [${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}] bg=${cs.backgroundColor}`; }); return `(${x},${y})\n  ` + stack.join('\n  '); }).join('\n');
}));
console.log(await p.evaluate(() => [...document.querySelectorAll('.sim-stage, .gsim, .gsim *, .stage, canvas')].slice(0, 25).map(e => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} bg=${getComputedStyle(e).backgroundColor}`; }).join('\n')));
console.log(await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 250 && r.width < 330 && r.height > 300 && r.top < 120; }).map(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return e.outerHTML.slice(0, 160) + ' | ' + [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] + ' pos=' + cs.position + ' top=' + cs.top + ' bottom=' + cs.bottom + ' pe=' + cs.pointerEvents + ' bg=' + cs.backgroundColor; }).join('\n')));
await b.close();
