// Run after npm run build. Uses the production /goblin/ path, not Vite dev mode.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');
const g2 = require('./g2-browser.cjs');

async function main() {
  const root = path.resolve('dist');
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://local').pathname;
    const relative = pathname.replace(/^\/goblin\//, '');
    const file = path.resolve(root, relative || 'index.html');
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end(); return;
    }
    const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = process.env.GOBLIN_TEST_URL || `http://127.0.0.1:${server.address().port}/goblin/?debug`;
  let browser;
  try {
  browser = await chromium.launch({
    executablePath: process.env.GOBLIN_CHROMIUM_EXECUTABLE || undefined,
    headless: process.env.GOBLIN_HEADED !== '1',
    args: process.env.GOBLIN_SOFTWARE_BROWSER ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
  });
  const errors = [], warnings = [], failedResponses = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const desktop = await context.newPage();
  const mobileContext = await browser.newContext({ viewport: { width: 744, height: 360 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const mobile = await mobileContext.newPage();
  for (const page of [desktop, mobile]) {
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); if (msg.type() === 'warning') warnings.push(msg.text()); });
    page.on('response', response => { if (response.status() >= 400) failedResponses.push(response.url()); });
  }
  const snapshot = page => page.evaluate(() => window.goblinDiagnostics());
  const point = async page => (await snapshot(page)).parts.find(part => part.id === 'head').screen;
    await Promise.all([desktop.goto(url), mobile.goto(url)]);
    await Promise.all([desktop.waitForFunction(() => window.goblinDiagnostics), mobile.waitForFunction(() => window.goblinDiagnostics)]);
    await mobile.locator('#startBtn').tap();
    await mobile.locator('#resetBtn').tap();
    const idleMs = Number(process.env.GOBLIN_IDLE_MS || 60050);
    console.log(`Checking ${idleMs / 1000} seconds before start and after reset (parallel desktop/mobile)...`);
    await Promise.all([desktop.waitForTimeout(idleMs), mobile.waitForTimeout(idleMs)]);
    for (const page of [desktop, mobile]) {
      const state = await snapshot(page);
      assert.equal(state.score, 0);
      assert.equal(state.time, 60);
      assert.equal(await page.locator('#objectives input:checked').count(), 0);
    }
    // Finish the touch round before desktop checks can run out its 60-second timer.
    const touchHead = await point(mobile);
    await mobile.touchscreen.tap(touchHead.x, touchHead.y);
    assert.ok((await snapshot(mobile)).score > 0, 'touch action scores');
    await mobile.setViewportSize({ width: 360, height: 744 });
    const portrait = await mobile.evaluate(() => {
      const bar = document.querySelector('#toolbar').getBoundingClientRect();
      const actions = document.querySelector('#actions').getBoundingClientRect();
      return { overlap: !(actions.right <= bar.left || actions.bottom <= bar.top || actions.left >= bar.right || actions.top >= bar.bottom) };
    });
    assert.equal(portrait.overlap, false, 'portrait actions must not cover the toolbar');
    await mobile.locator('[data-tool="hand"]').tap();
    await mobile.locator('#resetBtn').tap();
    assert.equal((await snapshot(mobile)).score, 0);
    // Let resize and the camera's new torso target render before sampling screen coordinates.
    await mobile.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const portraitHead=await point(mobile);await mobile.touchscreen.tap(portraitHead.x,portraitHead.y);
    assert.deepEqual((await snapshot(mobile)).hitParts,['head'],'portrait touch can still pick the head');
    await mobile.setViewportSize({ width: 744, height: 360 });
    await mobile.waitForFunction(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return r.width===innerWidth&&r.height===innerHeight;});
    const layout = await mobile.evaluate(() => {
      const canvas = document.querySelector('canvas').getBoundingClientRect();
      const bar = document.querySelector('#toolbar').getBoundingClientRect();
      const reset = document.querySelector('#actions').getBoundingClientRect();
      return { canvas: { width: canvas.width, height: canvas.height }, viewport: { width: innerWidth, height: innerHeight }, overlap: !(reset.right <= bar.left || reset.bottom <= bar.top || reset.left >= bar.right || reset.top >= bar.bottom) };
    });
    assert.equal(layout.canvas.width, layout.viewport.width); assert.equal(layout.canvas.height, layout.viewport.height);
    assert.equal(layout.overlap, false);
    assert.equal((await snapshot(mobile)).dpr, 1.5);
    await mobile.screenshot({ path: process.env.GOBLIN_MOBILE_SCREENSHOT || path.join(os.tmpdir(), 'goblin-g0-mobile.png') });
    const mobileState = await snapshot(mobile);
    await mobileContext.close();
    await desktop.bringToFront();

    await desktop.locator('#startBtn').click();
    await desktop.waitForTimeout(3500); // Pose and rendered world matrices differ from bind pose.
    const fallenHead=await point(desktop);
    await desktop.mouse.move(fallenHead.x,fallenHead.y);await desktop.mouse.down();
    const immediateResetPick=await desktop.evaluate(()=>{
      document.querySelector('#resetBtn').click();
      const p=window.goblinDiagnostics().parts.find(part=>part.id==='head').screen,canvas=document.querySelector('canvas');
      // Same-task boundary: no intervening render. Native mouse is still down, so capture is valid.
      canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,isPrimary:true,button:0,clientX:p.x,clientY:p.y}));
      const picked=window.goblinDiagnostics().hitParts;
      canvas.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1}));return picked;
    });
    await desktop.mouse.up();
    assert.deepEqual(immediateResetPick,['head'],'reset updates picking before the next render');
    const ids=(await snapshot(desktop)).parts.map(part=>part.id);
    assert.equal(new Set(ids).size,15);
    for(const id of ids){
      await desktop.locator('#resetBtn').click();
      const target=g2.pickPoint((await snapshot(desktop)).parts,id);
      await desktop.mouse.move(target.x,target.y);await desktop.mouse.down();
      assert.deepEqual((await snapshot(desktop)).hitParts,[id],`distinct picking: ${id}`);
      await desktop.mouse.up();
    }
    await desktop.locator('#resetBtn').click();
    const head = await point(desktop);
    await desktop.mouse.move(head.x, head.y); await desktop.mouse.down();
    assert.equal((await snapshot(desktop)).grabbed, true, 'mouse picks head');
    await desktop.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    assert.equal((await snapshot(desktop)).grabbed, false);
    await desktop.mouse.up();
    await desktop.locator('#helpBtn').click();
    const paused = await snapshot(desktop);
    await desktop.waitForTimeout(1100);
    const stillPaused=await snapshot(desktop);
    assert.equal(stillPaused.time, paused.time);assert.equal(stillPaused.paused, true);
    assert.deepEqual(stillPaused.parts.map(p=>[p.position,p.rotation]),paused.parts.map(p=>[p.position,p.rotation]),'pause freezes actual physics poses');
    await desktop.locator('#closeHelp').click();
    assert.equal((await snapshot(desktop)).paused,false);
    await desktop.locator('#resetBtn').click();
    const beforeBlur=await point(desktop);await desktop.mouse.move(beforeBlur.x,beforeBlur.y);await desktop.mouse.down();
    assert.equal((await snapshot(desktop)).grabbed,true);
    await desktop.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal((await snapshot(desktop)).paused, true);
    assert.equal((await snapshot(desktop)).grabbed,false,'focus loss cancels an active grab');
    assert.equal((await snapshot(desktop)).pointerDown,false);
    await desktop.mouse.up();
    await desktop.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.equal((await snapshot(desktop)).paused, false);
    await desktop.locator('#resetBtn').click();
    const beforeLostCapture=await point(desktop);await desktop.mouse.move(beforeLostCapture.x,beforeLostCapture.y);await desktop.mouse.down();
    assert.equal((await snapshot(desktop)).grabbed,true);
    // Capture changes are processed on the next native pointer event, not on a timer.
    await desktop.mouse.move(beforeLostCapture.x+1,beforeLostCapture.y);
    await desktop.evaluate(()=>document.querySelector('canvas').releasePointerCapture(1));
    await desktop.mouse.move(beforeLostCapture.x+2,beforeLostCapture.y);
    assert.equal((await snapshot(desktop)).grabbed,false,'native lostpointercapture cancels an active grab');
    await desktop.mouse.up();
    await desktop.locator('[data-tool="ball"]').click();
    for (let i = 0; i < 30; i++) {
      const target = await point(desktop);
      await desktop.mouse.click(target.x, target.y);
    }
    const spawned = await snapshot(desktop);
    assert.ok(spawned.projectiles > 0);
    assert.ok(spawned.projectiles <= 24);
    assert.ok(spawned.bodies <= 50);
    await desktop.locator('#resetBtn').click();
    const clean = await snapshot(desktop);
    assert.equal(clean.projectiles, 0); assert.equal(clean.bodies, 26); assert.equal(clean.joints, 14);
    for (let i = 0; i < 20; i++) await desktop.locator('#resetBtn').click();
    const reset = await snapshot(desktop);
    assert.equal(reset.bodies, clean.bodies); assert.equal(reset.joints, clean.joints);
    assert.equal(reset.geometries,clean.geometries);assert.equal(reset.textures,clean.textures);
    assert.equal(reset.score, 0); assert.equal(reset.grabbed, false);
    for(let i=0;i<10;i++){
      for(const name of ['colliders','joints','contacts'])await desktop.locator(`[data-view=${name}]`).check();
      await desktop.waitForTimeout(20);
      for(const name of ['colliders','joints','contacts'])await desktop.locator(`[data-view=${name}]`).uncheck();
    }
    await desktop.waitForTimeout(30);
    assert.equal((await snapshot(desktop)).geometries,clean.geometries,'debug geometries are disposed');
    assert.equal((await snapshot(desktop)).rigDebug.resources,0);
    for(const part of (await snapshot(desktop)).parts){assert.ok(part.meshError<1e-6);assert.ok(part.meshRotationError<.001);}
    // UI113 validates the interface below; it does not renew G2's physical drag acceptance.
    const g2Results=process.env.GOBLIN_UI113?{notRun:'UI scope; no renewed G2 physics acceptance'}:{core:await g2.core(desktop),cleanup:await g2.cleanup(desktop),mobile:await g2.mobile(desktop)};
    console.log(JSON.stringify({g2:g2Results}));
    if(process.env.GOBLIN_UI113){
      await desktop.setViewportSize({width:1280,height:720});await desktop.bringToFront();await desktop.locator('#resetBtn').click();
      assert.equal(await desktop.locator('html').getAttribute('lang'),'en');assert.match(await desktop.locator('#hint').innerText(),/Ready/);
      for(const button of await desktop.locator('[data-tool]').all())assert.ok(await button.getAttribute('title'));
      for(const tool of ['hand','glove','hammer','plunger','broom','fan','magnet','rock','ball','bowling','crate','barrel','fish','spring','ice']){await desktop.locator('#resetBtn').click();await desktop.locator('[data-tool='+tool+']').click();await desktop.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const p=await point(desktop);await desktop.mouse.move(p.x,p.y);await desktop.mouse.down();await desktop.waitForTimeout(50);await desktop.mouse.up();assert.equal(await desktop.locator('[data-tool='+tool+']').evaluate(e=>e.classList.contains('selected')),true);assert.equal((await snapshot(desktop)).phase,'active',tool+' begins an action');}
      await desktop.locator('#resetBtn').click();
      await desktop.locator('[data-tool=glove]').click();const target=await point(desktop);await desktop.mouse.click(target.x,target.y);
      await desktop.waitForFunction(()=>goblinDiagnostics().phase==='active');
      await desktop.waitForFunction(()=>goblinDiagnostics().phase==='ended',null,{timeout:65000});
      assert.match(await desktop.locator('#finalText').innerText(),/goals completed/);await desktop.screenshot({path:process.env.GOBLIN_END_SCREENSHOT||path.join(os.tmpdir(),'goblin-ui113-end.png')});
      await desktop.locator('#againBtn').click();assert.equal((await snapshot(desktop)).phase,'ready');assert.equal((await snapshot(desktop)).score,0);
      await desktop.locator('#helpBtn').click();assert.match(await desktop.locator('#help').innerText(),/grab and drag/);await desktop.locator('#closeHelp').click();
    }
    const samples = await desktop.evaluate(() => new Promise(resolve => {
      const samples = []; let previous;
      function sample(now) {
        if (previous !== undefined) samples.push({ delta: now - previous, ...window.goblinDiagnostics() });
        previous = now;
        if (samples.length >= 120) resolve(samples); else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }));
    const sorted = samples.map(s => s.delta).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)], p95 = sorted[Math.floor(sorted.length * .95)];
    assert.deepEqual(errors, []); assert.deepEqual(failedResponses, []);
    await desktop.screenshot({ path: process.env.GOBLIN_DESKTOP_SCREENSHOT || path.join(os.tmpdir(), 'goblin-g0-desktop.png') });
    console.log(JSON.stringify({ browser: browser.version(), url, checks: 'PASS', reset, mobile: mobileState, layout, medianFrameMs: median, p95FrameMs: p95, maxPhysicsMs: Math.max(...samples.map(s => s.physicsMs)), warnings: [...new Set(warnings)], errors, failedResponses }, null, 2));
  } finally {
    await browser?.close(); server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
