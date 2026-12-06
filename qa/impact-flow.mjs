// QA flow 0.25: Simulación → «Impacto ecológico» (synthetic GBIF/NASA fixtures, real static data).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const [w = '1440', h = '900', prefix = 'imp', place = 'La Loma'] = process.argv.slice(2);
const mobile = +w < 860;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, isMobile: mobile, hasTouch: mobile });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
const out = (k, v) => console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const nav = async label => { const sel = (await p.locator('.app-nav-bottom').isVisible()) ? '.app-nav-bottom' : '.app-nav-top'; await p.click(`${sel} >> role=button[name=/${label}/]`); await p.waitForTimeout(700); };
const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 2; });
await p.click('.intro-start'); await p.waitForTimeout(2300);
await nav('Simulación');
// place
const box = p.locator('input[role=combobox]').first();
if (!(await box.isVisible())) { const btn = p.locator('button[aria-label*="Buscar"]').first(); if (await btn.count()) await btn.click(); }
await p.locator('input[role=combobox]').first().fill(place); await p.waitForTimeout(1200); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
const panel = p.locator('.eco-impact');
await panel.scrollIntoViewIfNeeded();
out('1 panel cerrado', await panel.evaluate(el => ({ text: el.textContent.slice(0, 160), button: el.querySelector('button')?.textContent, disabled: el.querySelector('button')?.disabled })));
await p.screenshot({ path: `out/${prefix}-1-closed.png` });
const t0 = Date.now();
await panel.locator('button', { hasText: 'Explorar' }).click();
await p.waitForSelector('.eco-impact-body', { timeout: 10000 });
out('2 cuerpo cargado (ms)', Date.now() - t0);
out('2 cambio local', await p.textContent('.eco-impact-change').catch(() => null));
await p.locator('.eco-impact-prepare .primary-button').click();
await p.waitForSelector('.eco-impact-row', { timeout: 60000 });
await p.waitForFunction(() => !document.querySelector('.eco-impact-prepare'), null, { timeout: 90000 });
await p.waitForTimeout(800);
const counts = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.eco-impact-count')].map(b => [b.className.match(/eco-outcome-(\w+)/)[1], +b.querySelector('b').textContent])));
out('3 resultados (escenario por defecto)', await counts());
out('3 filas', await p.evaluate(() => [...document.querySelectorAll('.eco-impact-row')].slice(0, 6).map(r => r.querySelector('.eco-impact-name').textContent + ' | ' + r.querySelector('.eco-state').textContent + ' | ' + r.querySelector('.eco-small.eco-block').textContent)));
await panel.screenshot({ path: `out/${prefix}-3-panel.png` });
out('overflow', await overflow());
// extreme scenario: global +6 relative to current (≈ +7.4 over preindustrial is out of slider range); use the number input.
const num = p.locator('input[aria-label^="Temperatura global hipotética"]');
if (await num.count()) {
  await num.fill('6'); await num.press('Tab'); await p.waitForTimeout(1200);
  out('4 cambio local con +6 global', await p.textContent('.eco-impact-change'));
  out('4 resultados', await counts());
  await num.fill('-2'); await num.press('Tab'); await p.waitForTimeout(1200);
  out('5 cambio local con −2 global', await p.textContent('.eco-impact-change'));
  out('5 resultados', await counts());
  await num.fill('0.6'); await num.press('Tab'); await p.waitForTimeout(1200);
}
// group filter
const groups = await p.evaluate(() => [...document.querySelectorAll('#impact-group option')].map(o => o.value));
out('6 grupos', groups);
if (groups.includes('reptiles')) { await p.selectOption('#impact-group', 'reptiles'); await p.waitForTimeout(500); out('6 reptiles', await p.evaluate(() => [...document.querySelectorAll('.eco-impact-row .eco-impact-name')].map(e => e.textContent))); }
// open the first species with thermal data
const target = p.locator('.eco-impact-row', { hasText: /Holcosus|Anolis|Rhinella/ }).first();
if (await target.count()) {
  await target.locator('.eco-impact-open').click();
  await p.waitForTimeout(2500);
  out('7 estado tras clic', await p.evaluate(() => ({ dialogs: document.querySelectorAll('dialog').length, open: !!document.querySelector('dialog[open]'), msgs: [...document.querySelectorAll('.eco-impact-body .status-message, .eco-impact-body [role=status]')].map(e => e.textContent.slice(0, 120)) })));
  out('errores hasta aquí', errs);
  await p.waitForSelector('.eco-dialog[open]', { timeout: 15000 }); await p.waitForTimeout(1500);
  out('7 ficha', await p.evaluate(() => { const d = document.querySelector('.eco-dialog'); return { title: d.querySelector('h2').textContent, sections: [...d.querySelectorAll('.eco-sheet h3')].map(h => h.textContent), impact: d.querySelector('.eco-impact-sheet')?.textContent.slice(0, 400), thermal: d.querySelector('.eco-thermal')?.textContent.slice(0, 500) }; }));
  await p.screenshot({ path: `out/${prefix}-7-ficha.png` });
  await p.locator('.eco-dialog .eco-impact-sheet').screenshot({ path: `out/${prefix}-7b-impacto.png` });
  await p.locator('.eco-dialog .eco-thermal').screenshot({ path: `out/${prefix}-7c-termica.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
}
// region mode
await p.click('.sim-mode >> role=radio[name=/Región local/]'); await p.waitForTimeout(1200);
const panel2 = p.locator('.eco-impact');
await panel2.scrollIntoViewIfNeeded();
await panel2.locator('button', { hasText: 'Explorar' }).click(); await p.waitForTimeout(1500);
out('8 región: cambio local', await p.textContent('.eco-impact-change').catch(() => null));
out('8 región: resultados', await counts().catch(() => null));
await p.click('role=button[name=/Iniciar/]').catch(() => {}); await p.waitForTimeout(2500);
out('9 región tras iniciar: cambio', await p.textContent('.eco-impact-change').catch(() => null));
out('9 región: resultados', await counts().catch(() => null));
await p.locator('.eco-impact').screenshot({ path: `out/${prefix}-9-region.png` });
out('overflow final', await overflow());
out('errores', errs);
await b.close();
