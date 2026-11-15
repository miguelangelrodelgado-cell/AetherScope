// Automatic quality: steady slow frames lower the level; a single rendering stall does not.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const run = async mode => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await p.addInitScript(m => {
    const fake = 'ANGLE (NVIDIA GeForce RTX 3060 Direct3D11)';
    for (const C of [WebGLRenderingContext, typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext : null].filter(Boolean)) {
      const orig = C.prototype.getParameter;
      C.prototype.getParameter = function (k) { return k === 0x9246 || k === this.RENDERER ? fake : orig.call(this, k); };
    }
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 });
    const raf = window.requestAnimationFrame.bind(window);
    const t0 = performance.now();
    let stalled = false;
    window.requestAnimationFrame = cb => {
      if (m === 'slow') return setTimeout(() => raf(cb), 60);            // ≈ 14 fps
      if (m === 'stall' && !stalled && performance.now() - t0 > 16000) { stalled = true; return setTimeout(() => raf(cb), 6000); }
      return raf(cb);
    };
  }, mode);
  await p.goto('file:///home/claude/tools/out/index.html');
  await p.click('.intro-start'); await p.waitForTimeout(2500);
  const start = await p.evaluate(() => document.querySelector('.app').className.match(/quality-\w+/)?.[0]);
  await p.waitForTimeout(30000);
  const end = await p.evaluate(() => document.querySelector('.app').className.match(/quality-\w+/)?.[0]);
  console.log(`${mode}: ${start} → ${end}`);
  await b.close();
};
await run('slow');
await run('stall');
