// QA ONLY: runs against the QA preview build with stubs and synthetic fixtures (not part of the app).
// slow connection, interruption and resumption of the lab). Synthetic fixtures.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const out = (k, v) => console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
const kinds = calls => { const k = {}; for (const u of calls) { if (!/gbif|inaturalist/.test(u)) continue; const url = new URL(u); let kind = url.pathname.replace('/v1', '').replace(/\d+/g, '#'); if (kind === '/occurrence/search') kind += url.searchParams.get('facet') ? ' facet' : url.searchParams.get('mediaType') ? (url.searchParams.get('taxonKey') ? ' foto-especie' : ' fotos-región') : url.searchParams.get('hasCoordinate') ? ' coordenadas' : ''; k[kind] = (k[kind] ?? 0) + 1; } return k; };
const open = async (delay = 2) => {
  await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(d => { window.__FIXTURE_DELAY__ = d; window.__CALLS__ = []; }, delay);
  if (await p.locator('.intro-start').count()) { await p.click('.intro-start'); await p.waitForTimeout(2300); } else await p.waitForTimeout(800);
  await p.evaluate(() => { window.__CALLS__ = []; });
  const t = Date.now();
  await p.click('.app-nav-top >> role=button[name=/Biodiversidad/]');
  await p.waitForFunction(() => document.querySelectorAll('.eco-card:not(.is-loading)').length >= 24, null, { timeout: 120000 });
  const ms = Date.now() - t;
  await p.waitForTimeout(1500);
  return { calls: await p.evaluate(() => window.__CALLS__.slice()), ms };
};
const { calls: first, ms: firstMs } = await open();
out('1 primera visita: solicitudes', { total: first.filter(u => /gbif|inaturalist/.test(u)).length, porTipo: kinds(first), ms: firstMs });
const dup = first.filter((u, i) => first.indexOf(u) !== i && /gbif|inaturalist/.test(u));
out('1 solicitudes repetidas', dup.length);
const { calls: second, ms: secondMs } = await open();
out('2 segunda visita (recarga): solicitudes', { total: second.filter(u => /gbif|inaturalist/.test(u)).length, porTipo: kinds(second), ms: secondMs });
// Slow connection: clear storage, 1.5 s per answer. Time until the first card shows text.
await p.evaluate(async () => { indexedDB.deleteDatabase('aetherscope-biodiversity'); });
await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 1500; });
if (await p.locator('.intro-start').count()) { await p.click('.intro-start'); await p.waitForTimeout(2300); } else await p.waitForTimeout(800);
const ts = Date.now();
await p.click('.app-nav-top >> role=button[name=/Biodiversidad/]');
await p.waitForSelector('.eco-card:not(.is-loading)', { timeout: 120000 });
const firstCardMs = Date.now() - ts;
const progress = await p.evaluate(() => document.querySelector('.eco-progress')?.innerText.replace(/\s+/g, ' '));
out('3 conexión lenta (1,5 s por respuesta): primera tarjeta con texto', { ms: firstCardMs, progreso: progress });
await p.waitForFunction(() => document.querySelectorAll('.eco-card:not(.is-loading)').length >= 24, null, { timeout: 180000 });
out('3 conexión lenta: 24 tarjetas', { ms: Date.now() - ts });
// Lab: interrupt and resume.
await p.evaluate(() => { window.__FIXTURE_DELAY__ = 40; });
await p.click('.app-nav-top >> role=button[name=/Laboratorio/]');
await p.click('text=Preparar datos');
await p.waitForFunction(() => /Preparando: (\d+)/.test(document.querySelector('.eco-prepare')?.innerText ?? '') && Number(document.querySelector('.eco-prepare').innerText.match(/Preparando: (\d+)/)[1]) >= 15, null, { timeout: 120000 });
const midResults = await p.evaluate(() => document.querySelectorAll('.eco-row').length);
await p.click('text=Detener (lo preparado se conserva)');
await p.waitForTimeout(500);
const stopped = await p.evaluate(() => document.querySelector('.eco-prepare .status')?.innerText.replace(/\s+/g, ' '));
out('4 laboratorio interrumpido', { filasVisiblesDurante: midResults, estado: stopped });
// Reload the page (as if the tab had been closed) and continue.
await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 40; });
if (await p.locator('.intro-start').count()) { await p.click('.intro-start'); await p.waitForTimeout(2300); } else await p.waitForTimeout(800);
await p.click('.app-nav-top >> role=button[name=/Laboratorio/]'); await p.waitForTimeout(800);
const afterReload = await p.evaluate(() => ({ estado: document.querySelector('.eco-prepare .status')?.innerText.replace(/\s+/g, ' '), filas: document.querySelectorAll('.eco-row').length, boton: document.querySelector('.eco-prepare .primary-button')?.textContent }));
out('5 tras recargar', afterReload);
await p.evaluate(() => { window.__CALLS__ = []; });
await p.click('text=Continuar la preparación');
await p.waitForSelector('.eco-baseline', { timeout: 120000 });
await p.waitForFunction(() => !document.querySelector('.eco-prepare'), null, { timeout: 120000 });
const resumed = await p.evaluate(() => window.__CALLS__.slice());
out('5 reanudación: solicitudes', { porTipo: kinds(resumed), filas: await p.evaluate(() => document.querySelectorAll('.eco-row').length) });
console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'sin errores de consola');
await b.close();
