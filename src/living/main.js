import R from '@dimforge/rapier3d-compat';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { FixedClock } from '../runtime.js';
import { LivingGoblin } from './goblin.js';
import { clearing } from './clearing.js';

const message = document.querySelector('#message');
function start() {
  const canvas = document.querySelector('canvas');
  const pause = document.querySelector('#pause');
  const nudge = document.querySelector('#nudge');
  const count = document.querySelector('#count b');
  const game = new LivingGoblin();
  const view = clearing(canvas, game);
  const clock = new FixedClock();
  const raycaster = new Raycaster();
  let pointer = null, paused = false;

  function project(id) {
    const p = new Vector3().copy(game.rig.byId.get(id).body.translation()).project(view.camera);
    return { x: (1 + p.x) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
  }

  function aim(event) {
    const { clientX: x, clientY: y } = event;
    const head = project('head');
    const scale = Math.max(32, project('pelvis').y - head.y);
    const clamp = n => Math.max(-1, Math.min(1, n));
    game.attention = {
      x: clamp((x - head.x) / scale), y: clamp((head.y - y) / scale),
      near: Math.hypot(x - head.x, y - head.y) < scale * .85
    };
    raycaster.setFromCamera(new Vector2(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight), view.camera);
    return raycaster.ray;
  }

  function cancel() {
    const id = pointer?.id;
    pointer = game.attention = null;
    game.grab.cancel('cancel');
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  canvas.onpointerdown = event => {
    if (paused || pointer || event.button !== 0 || !event.isPrimary) return;
    const ray = aim(event);
    const hit = game.pick(ray.origin, ray.direction);
    if (!hit || !game.hold(hit, event.timeStamp / 1000)) return;
    const plane = new Plane().setFromNormalAndCoplanarPoint(view.camera.getWorldDirection(new Vector3()), hit.point);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, plane, start: event.timeStamp, dragged: false };
    canvas.setPointerCapture(pointer.id);
  };

  function move(event, final = false) {
    if (paused || !event.isPrimary || (pointer && event.pointerId !== pointer.id)) return;
    const ray = aim(event);
    if (!pointer) return;
    pointer.dragged ||= Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 7;
    const point = ray.intersectPlane(pointer.plane, new Vector3());
    if (point) game.grab.move(point, event.timeStamp / 1000, final);
  }
  canvas.onpointermove = event => move(event);
  canvas.onpointerup = event => {
    if (pointer?.id !== event.pointerId) return;
    move(event, true);
    if (!pointer.dragged && event.timeStamp - pointer.start < 260) {
      game.knock({ body: game.grab.body, point: game.grab.anchor() }, raycaster.ray.direction);
    } else game.grab.release(event.timeStamp / 1000);
    pointer = null;
    if (event.pointerType === 'touch') game.attention = null;
  };
  canvas.onpointercancel = canvas.onlostpointercapture = event => {
    if (pointer?.id === event.pointerId) cancel();
  };
  canvas.onpointerleave = () => { if (!pointer) game.attention = null; };

  function draw(delta, snap = false) {
    view.draw(delta, snap);
    nudge.disabled = paused || game.mode !== 'standing' || game.nudged !== null;
    if (count.textContent !== String(game.cycles)) count.textContent = game.cycles;
  }

  function setPaused(value) {
    cancel();
    paused = value;
    clock.reset();
    pause.title = pause.ariaLabel = paused ? 'Resume' : 'Pause';
    pause.querySelector('path').setAttribute('d', paused ? 'M6 4v16l13-8Z' : 'M8 5v14m8-14v14');
    message.textContent = 'Paused';
    message.hidden = !paused;
    draw(0);
  }
  pause.onclick = () => setPaused(!paused);
  nudge.onclick = () => game.nudge();
  document.querySelector('#reset').onclick = () => {
    cancel();
    game.reset();
    clock.reset();
    draw(0, true);
  };
  window.onresize = () => { cancel(); view.resize(); draw(0, true); };
  window.onblur = cancel;
  document.onvisibilitychange = () => { if (document.hidden) setPaused(true); };
  window.onpagehide = event => {
    cancel();
    if (!event.persisted) {
      cancelAnimationFrame(animation);
      view.dispose();
      game.dispose();
    }
  };
  let animation;
  function frame(now) {
    const steps = clock.advance(now / 1000, paused, () => game.step());
    if (steps) {
      view.sampleFrame(clock.elapsed);
      draw(steps * clock.step);
    }
    animation = requestAnimationFrame(frame);
  }
  message.hidden = true;
  draw(0, true);
  if (new URLSearchParams(location.search).has('debug')) {
    window.livingDiagnostics = () => ({
      mode: game.mode, cycles: game.cycles, held: game.grab.active, time: game.time, paused,
      head: project('head'), guard: game.guard, taunt: game.taunt, recoil: game.recoil,
      bodies: game.world.bodies.len(), joints: game.world.impulseJoints.len(),
      pixelRatio: canvas.width / innerWidth, ...view.stats.memory, calls: view.stats.render.calls, triangles: view.stats.render.triangles
    });
  }
  animation = requestAnimationFrame(frame);
}
R.init().then(start).catch(error => {
  message.textContent = 'Could not load the clearing. Check WebGL 2 and reload.';
  console.error(error);
});
