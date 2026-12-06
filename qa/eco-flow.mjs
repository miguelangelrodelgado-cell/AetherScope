// QA flow: Biodiversity + ecological lab (synthetic GBIF fixtures, real static assets).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const [w = '1440', h = '900', prefix = 'eco'] = process.argv.slice(2);
const mobile = +w < 860;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, isMobile: mobile, hasTouch: mobile });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
const out = (k, v) => console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const nav = async label => { const sel = (await p.locator('.app-nav-bottom').isVisible()) ? '.app-nav-bottom' : '.app-nav-top'; await p.click(`${sel} >> role=button[name=/${label}/]`); await p.waitForTimeout(600); };
const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await p.goto('file:///home/claude/tools/out/index.html'); await p.evaluate(() => { window.__FIXTURE_DELAY__ = 2; });
await p.click('.intro-start'); await p.waitForTimeout(2300);

// --- Biodiversity ---
await nav(mobile ? 'Biodiversidad' : 'Biodiversidad y riesgo');
await p.waitForSelector('.eco-card:not(.is-loading)', { timeout: 30000 });
await p.waitForTimeout(1500);
out('1 bio: título', await p.textContent('.eco-results-title'));
out('1 bio: tarjetas', await p.evaluate(() => ({ total: document.querySelectorAll('.eco-card').length, loaded: document.querySelectorAll('.eco-card:not(.is-loading)').length })));
out('1 bio: cobertura', await p.evaluate(() => [...document.querySelectorAll('.eco-countries li')].map(li => li.textContent.trim()).join(' | ')));
out('1 bio: categorías visibles', await p.evaluate(() => [...document.querySelectorAll('.eco-cat')].map(c => c.textContent.trim()).slice(0, 6)));
out('1 bio: límite térmico chip', await p.evaluate(() => document.querySelectorAll('.eco-evidence-chip').length));
await p.screenshot({ path: `out/${prefix}-1-bio.png` });
out('overflow bio', await overflow());
// group filter
await p.click('.eco-filters >> text=Anfibios'); await p.waitForTimeout(1200);
out('2 filtro anfibios', await p.textContent('.eco-results-title'));
await p.click('.eco-filters >> text=Fauna y flora'); await p.waitForTimeout(800);
await p.selectOption('#bio-conservation', 'national-threatened'); await p.waitForTimeout(1200);
out('3 amenazadas nacional', await p.textContent('.eco-results-title'));
await p.waitForSelector('.eco-card:not(.is-loading)', { timeout: 20000 }); await p.waitForTimeout(800);
out('3 categorías', await p.evaluate(() => [...document.querySelectorAll('.eco-card .eco-cat')].map(c => c.textContent.trim())));
await p.selectOption('#bio-conservation', 'all'); await p.waitForTimeout(1200);
await p.waitForSelector('.eco-card:not(.is-loading)', { timeout: 20000 }); await p.waitForTimeout(800);
// detail
await p.locator('.eco-card-open').nth(3).click(); await p.waitForSelector('.eco-dialog[open]'); await p.waitForTimeout(1500);
out('4 ficha', await p.evaluate(() => { const d = document.querySelector('.eco-dialog'); return { title: d.querySelector('h2').textContent, sections: [...d.querySelectorAll('.eco-sheet h3')].map(h => h.textContent), sensitivity: d.querySelector('.eco-sheet:nth-of-type(7)')?.textContent.slice(0, 160) }; }));
await p.screenshot({ path: `out/${prefix}-2-ficha.png` });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
out('4 ficha cerrada', await p.evaluate(() => !document.querySelector('.eco-dialog[open]')));
// region change
await p.selectOption('#bio-department', 'COL.12_2'); await p.waitForTimeout(1200);
out('5 región departamento', await p.textContent('.eco-results-title'));
await p.selectOption('#bio-municipality', 'COL.12.25_2'); await p.waitForTimeout(1200);
out('5 región municipio', await p.textContent('.eco-results-title'));
// pagination
const pager = await p.locator('.eco-pager').count();
if (pager) { await p.click('.eco-pager >> text=Siguiente'); await p.waitForTimeout(800); out('6 página', await p.textContent('.eco-pager span')); }

// --- Lab ---
await nav(mobile ? 'Laboratorio' : 'Laboratorio ecológico');
await p.waitForSelector('.eco-lab');
out('7 lab: aviso', await p.textContent('.eco-lab .sim-banner'));
await p.click('text=Preparar datos');
await p.waitForSelector('.eco-summary', { timeout: 120000 }); await p.waitForTimeout(800);
const counts = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.eco-state-box')].map(b => [b.className.match(/eco-outcome-(\w+)/)[1], Number(b.querySelector('b').textContent)])));
out('8 lab: estados ΔT 0', await counts());
out('8 lab: clima de referencia', await p.evaluate(() => document.querySelector('.eco-baseline dl')?.innerText.replace(/\s+/g, ' ').slice(0, 300)));
await p.screenshot({ path: `out/${prefix}-3-lab.png` });
const setRange = (sel, v) => p.evaluate(([s, value]) => { const el = document.querySelector(s); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
await setRange('#lab-dt', 4); await p.waitForTimeout(600);
out('9 lab: estados ΔT +4', await counts());
await setRange('#lab-dp', -40); await p.waitForTimeout(600);
out('9 lab: estados ΔT +4 ΔP -40', await counts());
out('10 alertas', await p.evaluate(() => ({ n: document.querySelectorAll('.eco-alert').length, first: document.querySelector('.eco-alert')?.innerText.replace(/\s+/g, ' ').slice(0, 260) })));
await setRange('#lab-year', 2030); await p.waitForTimeout(600);
out('11 año 2030 (trayectoria)', await counts());
await p.screenshot({ path: `out/${prefix}-4-lab-alerts.png`, fullPage: !mobile });
// first row details
await p.locator('.eco-row details summary').first().click(); await p.waitForTimeout(200);
out('12 detalle de evidencia', await p.evaluate(() => document.querySelector('.eco-row details')?.innerText.replace(/\s+/g, ' ').slice(0, 400)));
await p.click('text=Restablecer'); await p.waitForTimeout(600);
out('13 restablecer', await counts());
// navigate away and back: data stays prepared (stored), no re-download
const callsBefore = await p.evaluate(() => (window.__CALLS__ || []).length);
await nav('Simulación'); await nav(mobile ? 'Laboratorio' : 'Laboratorio ecológico');
await p.waitForSelector('.eco-summary', { timeout: 20000 });
out('14 vuelta sin volver a descargar', { extraCalls: await p.evaluate(n => (window.__CALLS__ || []).length - n, callsBefore) });
out('overflow lab', await overflow());
// EN
await p.click('.topbar .language-switch >> text=EN').catch(() => {}); await p.waitForTimeout(400);
out('15 inglés', await p.evaluate(() => document.querySelector('.eco-lab h2')?.textContent));
console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'sin errores de consola');
await b.close();
