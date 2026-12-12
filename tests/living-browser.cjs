// Run against the normal production build, mounted under the Pages prefix.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const productionServer = require('./production-server.cjs');

async function main() {
  const server = await productionServer();
  const url = `http://127.0.0.1:${server.address().port}/goblin/`;
  const errors = [], warnings = new Set();
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.GOBLIN_CHROMIUM_EXECUTABLE || undefined,
      args: process.env.GOBLIN_SOFTWARE_BROWSER ? ['--enable-unsafe-swiftshader'] : []
    });
    for (const touch of [false, true]) {
      const viewport = touch ? { width: 744, height: 360 } : { width: 1024, height: 640 };
      const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
        if (m.type() === 'warning') warnings.add(m.text());
      });
      page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
      await page.goto(url);
      const link = page.locator('.living-link');
      assert.equal(await link.evaluate(a => a.href), url + 'living/');
      await link.click();
      await page.waitForURL(url + 'living/');
      await page.locator('#message').waitFor({ state: 'hidden' });
      await page.goto(url + 'living/?debug');
      await page.waitForFunction(() => window.livingDiagnostics);
      const state = () => page.evaluate(() => livingDiagnostics());
      const head = async () => (await state()).head;
      const start = await state();
      const backend = await page.evaluate(() => {
        const gl = document.querySelector('canvas').getContext('webgl2');
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
      });
      if (!touch) {
        await page.mouse.move(70, 120);
        await page.waitForFunction(() => livingDiagnostics().headYaw < -.24);
        await page.mouse.move(930, 360);
        await page.waitForFunction(() => livingDiagnostics().headYaw > .24 && livingDiagnostics().headPitch < -.1);
      }
      await page.waitForFunction(() => livingDiagnostics().taunt > .7);
      await page.waitForFunction(() => livingDiagnostics().movement === 'approach');
      await page.locator('#feint').waitFor({ state: 'visible' });
      const close = await state();
      const scale = s => s.hips.y - s.head.y;
      assert.ok(close.pelvis.z - start.pelvis.z > .9);
      assert.ok(scale(close) > scale(start) * 1.08, 'approach is visible from camera');
      const x = close.head.x - scale(close) * .75;
      if (touch) await page.touchscreen.tap(x, close.head.y);
      else await page.mouse.move(x, close.head.y);
      await page.waitForFunction(() => livingDiagnostics().movement === 'dodge');
      await page.waitForFunction(() => !livingDiagnostics().movement);
      const sidestep = await state();
      assert.ok(sidestep.pelvis.x > .7 && sidestep.head.x > close.head.x + 30);
      if (touch) {
        await page.setViewportSize({ width: 360, height: 744 });
        await page.waitForFunction(() => document.querySelector('canvas').clientWidth === 360);
        const portrait = await state();
        assert.ok(portrait.head.x + .8 * scale(portrait) < 360, 'ears stay in frame');
        await page.setViewportSize(viewport);
        await page.waitForFunction(() => document.querySelector('canvas').clientWidth === 744);
      }
      const poke = await head();
      if (touch) await page.touchscreen.tap(poke.x, poke.y);
      else await page.mouse.click(poke.x, poke.y);
      await page.waitForFunction(() => livingDiagnostics().movement === 'catch' && livingDiagnostics().flinch > .25);
      await page.waitForFunction(() => !livingDiagnostics().movement);
      const caught = await state();
      assert.equal(caught.mode, 'standing');
      assert.equal(caught.cycles, 0);
      assert.equal(caught.bodies, 15);
      assert.equal(caught.joints, 14);
      assert.ok(sidestep.pelvis.z - caught.pelvis.z > .2);

      await page.locator('#nudge').click();
      await page.waitForFunction(() => livingDiagnostics().recoil > .4);
      await page.waitForFunction(() => livingDiagnostics().recoil === 0);
      await page.waitForFunction(() => livingDiagnostics().movement === 'retreat' && livingDiagnostics().pelvis.z < .7);
      let hit = await head();
      const session = touch && await page.context().newCDPSession(page);
      const finger = (type, dx) => session.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x: hit.x + dx, y: hit.y, id: 1 }]
      });
      if (touch) {
        await finger('touchStart', 0);
        await finger('touchMove', -5);
      } else {
        await page.mouse.move(hit.x, hit.y);
        await page.mouse.down();
        await page.mouse.move(hit.x - 5, hit.y);
      }
      await page.waitForFunction(() => livingDiagnostics().brace > .5);
      const light = await state();
      assert.equal(light.held, false);
      assert.equal(light.touching, true);
      assert.equal(light.mode, 'standing');
      if (touch) await finger('touchMove', -90);
      else await page.mouse.move(hit.x - 100, hit.y, { steps: 4 });
      assert.equal((await state()).held, true);
      await page.waitForFunction(() => livingDiagnostics().resisting);
      if (touch) await finger('touchEnd');
      else await page.mouse.up();
      assert.equal((await state()).held, false);
      await page.waitForFunction(() => livingDiagnostics().fallReach > .15);
      const brace = await page.waitForFunction(() => {
        const { recovery } = livingDiagnostics();
        return recovery?.progress >= .46 && recovery.progress < .64 && recovery;
      });
      const { arm, foot, route } = await brace.jsonValue();
      assert.ok(['front', 'back', 'left', 'right'].includes(route));
      assert.equal(foot, arm === 'L' ? 'footR' : 'footL');
      if (!touch) {
        const p = await head();
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        assert.equal((await state()).touching, true);
        await page.mouse.move(p.x + 120, p.y - 100, { steps: 5 });
        assert.equal((await state()).held, true);
        assert.equal((await state()).recovery, null);
        assert.equal((await state()).cycles, 0);
        await page.mouse.up();
        assert.equal((await state()).held, false);
      }
      await page.waitForFunction(() => livingDiagnostics().cycles === 1 && livingDiagnostics().guard > .7);
      await page.waitForFunction(() => livingDiagnostics().movement === 'retreat');
      await page.locator('#pause').click();
      const paused = await state();
      assert.equal(paused.paused, true);
      await page.waitForTimeout(200);
      assert.equal((await state()).time, paused.time);
      assert.deepEqual((await state()).pelvis, paused.pelvis);
      await page.locator('#reset').click();
      const clean = await state();
      for (const key of ['bodies', 'joints', 'textures', 'geometries', 'cycles', 'mode', 'guard', 'movement', 'recovery']) {
        assert.equal(clean[key], start[key], key);
      }
      await page.locator('#pause').click();
      await page.waitForFunction(() => livingDiagnostics().time > .15);
      const frames = await page.evaluate(() => new Promise(resolve => {
        const samples = [];
        let last;
        function sample(now) {
          if (last !== undefined) samples.push(now - last);
          last = now;
          if (samples.length < 60) requestAnimationFrame(sample);
          else resolve(samples.sort((a, b) => a - b));
        }
        requestAnimationFrame(sample);
      }));
      console.log({ browser: browser.version(), url, backend, viewport, touch, start, finalRatio: (await state()).pixelRatio, medianMs: frames[30], p95Ms: frames[57] });
      await page.locator('#reset').click();
      const fresh = await state();
      hit = fresh.head;
      const dx = (touch ? -1 : 1) * scale(fresh);
      if (touch) {
        await finger('touchStart', 0);
        await finger('touchMove', dx * .16);
      } else {
        await page.mouse.move(hit.x, hit.y);
        await page.mouse.down();
        await page.mouse.move(hit.x + dx * .16, hit.y);
      }
      await page.waitForFunction(() => livingDiagnostics().movement === 'sidestep');
      await page.waitForFunction(() => !livingDiagnostics().movement);
      if (touch) {
        await finger('touchMove', dx * .34);
        await finger('touchEnd');
      } else {
        await page.mouse.move(hit.x + dx * .34, hit.y);
        await page.mouse.up();
      }
      const saved = await state();
      assert.equal(saved.mode, 'standing');
      assert.ok(!saved.held && !saved.touching && !saved.cycles);
      assert.ok(saved.pelvis.x * Math.sign(dx) > .25 && Math.abs(saved.pelvis.z) < .05);
      await page.close();
      assert.deepEqual(errors, []);
    }
    console.log({ warnings: [...warnings], errors });
  } finally {
    await browser?.close();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
