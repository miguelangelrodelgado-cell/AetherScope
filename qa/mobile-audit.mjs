// QA ONLY: runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
// Mobile audit of Predicciones NASA: thermal layer + warnings (QA preview, stubs).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const [w = '390', h = '844', prefix = 'ma', shotsOnly = ''] = process.argv.slice(2);
const mobile = +w < 860 || +h < 500;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const out = (k, v) => console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const nav = async label => { const sel = (await p.locator('.app-nav-bottom').isVisible()) ? '.app-nav-bottom' : '.app-nav-top'; await p.click(`${sel} >> role=button[name=/${label}/]`); await p.waitForTimeout(500); };
const tap = async sel => { const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); if (mobile) await el.tap(); else await el.click(); await p.waitForTimeout(350); };
const state = () => p.evaluate(() => {
  const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const inView = el => { if (!vis(el)) return false; const r = el.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; };
  const globe = document.querySelector('.globe-wrap svg[data-stub=globe]');
  const key = document.querySelector('.stage-key');
  const o = window.__QA_THERMAL__?.userData?.thermal;
  return {
    radio: [...document.querySelectorAll('.thermal-control [role=radio]')].map(r => r.getAttribute('aria-checked') === 'true' ? r.textContent.trim() : null).filter(Boolean).join('/'),
    cells: globe ? globe.querySelectorAll('polygon[data-gc=thermal]').length : 0,
    mesh: o ? `${o.vertices}v op${o.mesh.material.opacity}` : null,
    firstFill: globe?.querySelector('polygon[data-gc=thermal]')?.getAttribute('fill') ?? null,
    markers: document.querySelectorAll('.globe-wrap .geo-mark').length,
    stageKey: vis(key), stageKeyInView: inView(key),
    stageLegend: document.querySelector('.stage-key .thermal-legend-title')?.textContent.trim() ?? null,
    stageTicks: [...document.querySelectorAll('.stage-key .thermal-ticks span')].map(s => s.textContent).join(' '),
    panelLegend: document.querySelector('.side-panel .thermal-legend-title')?.textContent.trim() ?? null,
    panelTicks: [...document.querySelectorAll('.side-panel .thermal-ticks span')].map(s => s.textContent).join(' '),
    range: document.querySelector('.side-panel .thermal-range, .side-panel .thermal-legend .fine-print')?.textContent.trim().slice(0, 70) ?? null,
    evalKey: vis(document.querySelector('.stage-key .eval-key')),
    stagePending: document.querySelector('.stage-key .thermal-stage-status')?.textContent.trim() ?? null,
    counts: document.querySelector('.eval-counts')?.innerText.replace(/\s+/g, ' ') ?? null,
    overflow: document.documentElement.scrollWidth - innerWidth,
    yearButtons: [...document.querySelectorAll('.year-head .icon-round')].map(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1 && r.width > 0 ? 'ok' : 'fuera'; }).join('/'),
    badge: (() => { const el = document.querySelector('.globe-badge'); if (!el) return null; const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)} ${el.scrollWidth > el.clientWidth + 1 ? 'cortado' : 'completo'}`; })(),
    canvas: (() => { const c = document.querySelector('.globe-wrap'); const r = c?.getBoundingClientRect(); return r ? `${Math.round(r.width)}x${Math.round(r.height)}` : null; })()
  };
});
const clipped = () => p.evaluate(() => {
  // Text of warnings / legends / keys cut off or outside the viewport.
  const sel = '.stage-key, .stage-key *, .eval-legend li, .eval-counts li, .globe-badge, .thermal-legend, .status, .eval-download, .year-dock';
  const bad = [];
  for (const el of document.querySelectorAll(sel)) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    if (r.right > innerWidth + 1 || r.left < -1) bad.push(`${el.className || el.tagName} fuera (${Math.round(r.left)}–${Math.round(r.right)})`);
    if ((cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1) bad.push(`${el.className} cortado`);
  }
  return [...new Set(bad)].slice(0, 8);
});
const overlaps = () => p.evaluate(() => {
  // The stage key must not cover the stage toolbar, the badge or the year dock.
  const r = s => document.querySelector(s)?.getBoundingClientRect();
  const key = r('.stage-key'); if (!key || !key.width) return 'sin clave';
  const hit = (a, b) => a && b && b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  return ['.stage-toolbar-bottom', '.stage-toolbar-top', '.globe-badge', '.year-dock', '.projection-toggle'].filter(s => hit(key, r(s))).join(',') || 'ninguno';
});
const top = async () => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200); };

await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 2; });
await p.click('.intro-start'); await p.waitForTimeout(2300);
await nav('Predicciones');
out('viewport', `${w}x${h} móvil=${mobile}`);
// 1 · thermal on before the evaluation exists: honest pending state, visible near the globe
await tap('.thermal-control >> text=Encendida');
out('1a Encendida sin evaluación', await state());
await top(); await p.screenshot({ path: `out/${prefix}-0-pending.png` });
await tap('text=Calcular la evaluación');
await p.waitForSelector('.eval-summary', { timeout: 60000 }); await p.waitForTimeout(400);
out('1b Encendida con evaluación', await state());
await top(); await p.screenshot({ path: `out/${prefix}-1-on.png` });
out('1c solapes de la clave', await overlaps());
// thermal cell by tap (touch has no hover)
if (mobile) {
  await top();
  const box = await p.locator('.globe-wrap').boundingBox();
  await p.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5); await p.waitForTimeout(400);
  out('2 toque en celda térmica (Encendida)', await p.evaluate(() => { const t = document.querySelector('.thermal-tooltip'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').slice(0, 120) : 'sin ficha'; }));
  await p.screenshot({ path: `out/${prefix}-3-tap.png` });
}
if (mobile) {
  // a drag (turning the globe) hides the cell tooltip
  const box = await p.locator('.globe-wrap').boundingBox();
  await p.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); const o = { pointerType: 'touch', pointerId: 7, bubbles: true, clientX: x, clientY: y, isPrimary: true }; el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x + 40 })); el.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x + 40 })); }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await p.waitForTimeout(200);
  out('2b arrastre oculta la ficha', await p.evaluate(() => document.querySelector('.thermal-tooltip')?.hidden));
}
// 5 · warnings (Ambas): markers above the thermal layer, key on the stage
await tap('.thermal-control >> text=Ambas');
const both = await state(); out('5 Ambas', both);
await top(); await p.screenshot({ path: `out/${prefix}-2-both.png` });
out('5b solapes de la clave', await overlaps());
out('5c textos cortados/fuera', await clipped());
// tap on a marker opens its detail
await top();
// a warning symbol that is on top at its own position (dense markers overlap near the limb)
const pick = await p.evaluate(() => { for (const m of document.querySelectorAll('.globe-wrap .geo-mark-high, .globe-wrap .geo-mark-attention')) { const r = m.getBoundingClientRect(); if (!r.width) continue; const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); if (hit && m.contains(hit)) return { x, y, label: m.getAttribute('aria-label') }; } return null; });
if (pick) { if (mobile) await p.touchscreen.tap(pick.x, pick.y); else await p.mouse.click(pick.x, pick.y); await p.waitForTimeout(500); out('5d detalle tras tocar un aviso', { aviso: pick.label, detalle: await p.evaluate(() => document.querySelector('.eval-detail')?.innerText.replace(/\s+/g, ' ').slice(0, 120) ?? null) }); } else out('5d detalle tras tocar un aviso', 'ningún aviso tocable');
// 3 · year and scenario
const before = await state();
await tap('[role=radiogroup][aria-label="Escenario de emisiones"] >> text=SSP5-8.5');
await p.waitForSelector('.eval-summary', { timeout: 60000 }); await p.waitForTimeout(500);
const ssp585 = await state();
out('3a SSP5-8.5', { cells: ssp585.cells, firstFill: ssp585.firstFill, counts: ssp585.counts, legend: ssp585.panelLegend, changed: ssp585.firstFill !== before.firstFill || ssp585.counts !== before.counts });
await p.evaluate(() => { const r = document.querySelector('.year-dock input[type=range]'); if (r) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(r, '2090'); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); r.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); r.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); } });
await p.waitForTimeout(600);
await p.waitForSelector('.eval-summary', { timeout: 60000 }); await p.waitForTimeout(500);
const y2090 = await state();
out('3b año → 2090 (4 leyenda)', { cells: y2090.cells, legend: y2090.panelLegend, stage: y2090.stageLegend, counts: y2090.counts, range: y2090.range });
// anomaly legend
await tap('.thermal-control >> text=Anomalía térmica');
const an = await state(); out('4 Anomalía', { panel: an.panelLegend, ticks: an.panelTicks, stage: an.stageLegend, stageTicks: an.stageTicks, firstFill: an.firstFill });
// 7 · navigation away and back
await nav('Simulación'); await p.waitForTimeout(400);
out('7a en Simulación, celdas en el globo', (await state()).cells);
await nav('Predicciones'); await p.waitForTimeout(800);
await p.waitForSelector('.eval-summary', { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(500);
out('7b de vuelta en Predicciones', await state());
// 2D map
// 6 · orientation change
await p.setViewportSize({ width: +h, height: +w }); await p.waitForTimeout(700);
const land = await state(); out('6 horizontal', { canvas: land.canvas, cells: land.cells, stageKey: land.stageKey, overflow: land.overflow, radio: land.radio });
await top(); await p.screenshot({ path: `out/${prefix}-4-landscape.png` });
out('6b solapes en horizontal', await overlaps());
await p.setViewportSize({ width: +w, height: +h }); await p.waitForTimeout(700);
const back = await state(); out('6c vuelta a vertical', { canvas: back.canvas, cells: back.cells, overflow: back.overflow });
// off
await tap('.thermal-control >> text=Apagada');
const off = await state(); out('1d Apagada', { cells: off.cells, stageLegend: off.stageLegend, markers: off.markers, evalKey: off.evalKey });
out('8 errores de consola', errs.length ? errs : 'ninguno');
await b.close();
