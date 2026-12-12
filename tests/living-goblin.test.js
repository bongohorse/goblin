import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { Scene, Vector3 } from 'three';
import { character } from '../src/living/character.js';
import { LivingGoblin } from '../src/living/goblin.js';
import { worldAnchor } from '../src/goblin-rig.js';

await R.init();
function create(t) {
  const game = new LivingGoblin();
  t.after(() => game.dispose());
  return game;
}
const part = (game, id) => game.rig.byId.get(id).body;
const vec = v => new Vector3().copy(v);
const pos = (game, id) => vec(part(game, id).translation());
const tick = (game, n) => { for (let i = 0; i < n; i++) game.step(); };
function pickHead(game) {
  const hit = game.pick(pos(game, 'head').add(new Vector3(0, 0, 3)), new Vector3(0, 0, -1));
  assert.equal(hit.body, part(game, 'head'));
  return hit;
}
function until(game, mode) {
  for (let i = 0; i < 600 && game.mode !== mode; i++) game.step();
  assert.equal(game.mode, mode);
}
function grounded(game) {
  let min = Infinity;
  for (const { collider } of game.rig.byId.values()) {
    min = Math.min(min, game.floor.contactCollider(collider, 4).distance);
  }
  assert.ok(Math.abs(min) < .00001, 'assisted pose stays on the floor');
  for (const { spec } of game.rig.joints.values()) {
    const a = worldAnchor(part(game, spec.parent), spec.anchorA);
    const b = worldAnchor(part(game, spec.child), spec.anchorB);
    assert.ok(vec(a).distanceTo(b) < .00001, spec.id);
  }
}

test('spontaneous wave, tracking and assisted nudge leave feet planted', t => {
  const g = create(t);
  const feet = ['footL', 'footR'].map(id => pos(g, id));
  const resting = pos(g, 'handL');
  for (let i = 0; i < 140; i++) {
    g.step();
    grounded(g);
    for (const [j, id] of ['footL', 'footR'].entries()) assert.ok(feet[j].distanceTo(pos(g, id)) < 1e-5);
  }
  assert.ok(pos(g, 'handL').y > resting.y + .8);
  g.attention = { x: 1, y: 1, near: true };
  tick(g, 27);
  assert.ok(g.lookX > .95 && g.taunt < .05);
  assert.equal(g.guard, 0);
  const before = pos(g, 'head');
  g.nudge();
  tick(g, 8);
  assert.ok(pos(g, 'head').z < before.z - .18);
  g.nudge();
  g.step();
  assert.ok(g.recoil > .9, 'a repeated nudge cannot snap the head back to neutral');
  tick(g, 36);
  assert.equal(g.recoil, 0);
  assert.equal(g.cycles, 0);
});

test('three unreset falls cover both recovery paths, guard memory and grounded joint poses', t => {
  const g = create(t), sides = new Set();
  for (const direction of [-1, 1, -1]) {
    tick(g, 120);
    const hit = pickHead(g);
    g.knock(hit, new Vector3(0, 0, direction));
    assert.ok(hit.body.isDynamic());
    assert.ok(hit.body.linvel().z * direction > 3);
    until(g, 'rising');
    sides.add(g.recovery.prone);
    const here = pos(g, 'pelvis');
    assert.ok(pos(g, 'head').y < .55, 'head reached the ground, including kneeling falls');
    for (let i = 0; g.mode === 'rising' && i < 120; i++) {
      g.step();
      grounded(g);
    }
    assert.equal(g.mode, 'standing');
    assert.ok(Math.abs(here.z - pos(g, 'pelvis').z) < .01);
    assert.ok(Math.abs(here.x - pos(g, 'pelvis').x) < .01);
    tick(g, 20);
    assert.ok(g.guard > .9, 'immediate protective pose without hover');
  }
  assert.equal(g.cycles, 3);
  assert.equal(sides.size, 2);
  tick(g, 100);
  assert.ok(g.guard < .01);
  g.attention = { x: 0, y: 0, near: true };
  tick(g, 30);
  assert.ok(g.guard > .9 && pos(g, 'handL').y > 1.8);
  tick(g, 400);
  assert.ok(g.guard < .01);
});

test('interruption inherits motion, held body blocks recovery, release and reset clean up', t => {
  const g = create(t);
  g.knock(pickHead(g), new Vector3(0, 0, -1));
  until(g, 'rising');
  tick(g, 30);
  const hit = pickHead(g), before = pos(g, 'head'), velocity = vec(hit.body.linvel());
  assert.ok(velocity.length() > .1);
  assert.ok(g.hold(hit, g.time));
  assert.ok(before.distanceTo(pos(g, 'head')) < 1e-5);
  assert.ok(velocity.distanceTo(hit.body.linvel()) < 1e-5);
  assert.ok(g.grab.anchor().distanceTo(hit.point) < 1e-5);
  tick(g, 245);
  assert.equal(g.mode, 'dynamic');
  assert.equal(g.cycles, 0);
  g.grab.release(g.time);
  until(g, 'standing');
  assert.equal(g.cycles, 1);
  for (let i = 0; i < 5; i++) {
    assert.ok(g.hold(pickHead(g), g.time));
    tick(g, 3);
    g.reset();
    assert.equal(g.world.bodies.len(), 15);
    assert.equal(g.world.impulseJoints.len(), 14);
    assert.ok(!g.grab.active && !g.wary && !g.cycles);
    assert.ok(pos(g, 'pelvis').length() < 1.2);
    grounded(g);
    tick(g, 1);
    assert.ok(vec(part(g, 'head').linvel()).length() < .5);
  }
});

function waitForMove(g, kind) {
  for (let i = 0; i < 600 && g.feet.move?.kind !== kind; i++) g.step();
  assert.equal(g.feet.move?.kind, kind);
}

function checkWalk(g, kind) {
  waitForMove(g, kind);
  const feet = ['footL', 'footR'];
  const raised = new Set();
  let last = feet.map(id => pos(g, id));
  const start = pos(g, 'pelvis');
  for (let i = 0; i < 180 && g.feet.move; i++) {
    g.step();
    grounded(g);
    const current = feet.map(id => pos(g, id));
    // Check actual Rapier contact distances and movement, independently
    // of which leg the controller thinks is supporting the character.
    const gaps = feet.map(id => g.floor.contactCollider(g.rig.byId.get(id).collider, 1).distance);
    assert.ok(gaps.some((gap, j) => gap < 1e-5 && current[j].distanceTo(last[j]) < 1e-5));
    gaps.forEach((gap, j) => { if (gap > .06) raised.add(feet[j]); });
    assert.ok(Math.abs(pos(g, 'pelvis').x - start.x) < .02);
    last = current;
  }
  assert.equal(g.feet.move, null);
  assert.equal(raised.size, 2);
  return pos(g, 'pelvis').z - start.z;
}

test('curiosity, nudge and renewed approach alternate feet without skating or unbounded drift', t => {
  const g = create(t);
  assert.ok(checkWalk(g, 'approach') > .9);
  tick(g, 240);
  assert.equal(g.feet.move, null);
  g.nudge();
  assert.ok(checkWalk(g, 'retreat') < -1.6);
  assert.ok(checkWalk(g, 'approach') > 1.6);
  assert.ok(Math.abs(pos(g, 'pelvis').z - .96) < .001);
  assert.equal(g.cycles, 0);
});

test('feint closes a live stride, dodges away once and respects both lateral bounds', t => {
  const g = create(t);
  waitForMove(g, 'approach');
  tick(g, 10);
  const before = pos(g, 'footL');
  const feint = x => g.notice({ x, y: 0, near: true });
  feint(-.7);
  g.step();
  assert.ok(pos(g, 'footL').distanceTo(before) < .05);
  waitForMove(g, 'dodge');
  assert.ok(pos(g, 'pelvis').z < .3);
  tick(g, 17);
  for (const id of ['footL', 'footR']) assert.ok(pos(g, id).y > .18);
  for (let i = 0; i < 190; i++) { feint(-.7); g.step(); }
  assert.equal(g.feet.move, null);
  assert.ok(Math.abs(pos(g, 'pelvis').x - .74) < .001);
  g.attention = null;
  feint(-.7);
  tick(g, 45);
  assert.equal(g.feet.move, null);
  for (const x of [0, -.74, -.74]) {
    g.attention = null;
    feint(.7);
    tick(g, 110);
    assert.ok(Math.abs(pos(g, 'pelvis').x - x) < .001);
  }
  g.reset();
  assert.equal(g.feet.move, null);
  assert.equal(pos(g, 'pelvis').x, 0);
});

test('a direct grip wins mid-step and in flight, recovery retreats from the actual fall site', t => {
  const g = create(t);
  for (const kind of ['approach', 'dodge']) {
    g.reset();
    if (kind === 'dodge') g.notice({ x: .6, y: 0, near: true });
    waitForMove(g, kind);
    tick(g, 17);
    const hit = pickHead(g);
    const velocity = vec(hit.body.linvel());
    assert.ok(velocity.length() > .2);
    assert.ok(g.hold(hit, g.time));
    assert.equal(g.feet.move, null);
    assert.ok(velocity.distanceTo(hit.body.linvel()) < 1e-5);
    assert.ok(g.grab.anchor().distanceTo(hit.point) < 1e-5);
    tick(g, 65);
    assert.equal(g.mode, 'dynamic');
    g.grab.release(g.time);
    until(g, 'rising');
    const landed = pos(g, 'pelvis');
    until(g, 'standing');
    assert.equal(g.cycles, 1);
    assert.ok(checkWalk(g, 'retreat') < -.7);
    const end = pos(g, 'pelvis');
    assert.ok(Math.abs(end.z - landed.z + .72) < .001);
    assert.ok(Math.abs(end.x - landed.x) < .001);
  }
});

const push = new Vector3(0, 0, -1);

test('a poke during either wave lowers the same arm without snapping across the body', t => {
  const g = create(t);
  for (const [frame, hand] of [[140, 'handL'], [450, 'handR']]) {
    g.reset();
    tick(g, frame);
    assert.ok(g.taunt > .9 && pos(g, hand).y > 1.8);
    g.press(pickHead(g), g.time);
    g.release(g.time, push);
    for (let i = 0; i < 20; i++) {
      g.step();
      for (const id of ['handL', 'handR']) assert.ok(vec(part(g, id).linvel()).length() < 12);
    }
    assert.ok(g.taunt < .05);
  }
});

test('eyes lead a small whole-head turn, then release it without twisting the physical neck', t => {
  const g = create(t);
  const scene = new Scene(), sync = character(scene);
  const visual = scene.getObjectByName('head-visual');
  const normal = () => visual.getWorldDirection(new Vector3());
  g.notice({ x: 1, y: 1, near: false });
  tick(g, 4);
  assert.ok(g.lookX > .5 && g.headYaw > 0 && g.headYaw < .05);
  tick(g, 60);
  sync(g);
  assert.ok(g.headYaw <= .32 && normal().x > .28 && normal().y > .1);
  assert.ok(Math.abs(part(g, 'head').rotation().y) < 1e-5);
  g.notice({ x: -1, y: -1, near: false });
  tick(g, 65);
  sync(g);
  assert.ok(normal().x < -.28 && normal().y < -.1);
  grounded(g);
  g.attention = null;
  tick(g, 60);
  assert.ok(Math.abs(g.headYaw) < .005 && Math.abs(g.headPitch) < .005);
});

test('one light touch on each part stays upright, braces and takes a planted catch step', t => {
  const g = create(t);
  for (const { body } of g.rig.byId.values()) {
    g.reset();
    const before = pos(g, 'head');
    g.press({ body, point: vec(body.translation()) }, g.time);
    assert.ok(!g.grab.active && body.isKinematic());
    g.release(g.time, push);
    tick(g, 6);
    assert.ok(g.balance.flinch > .3 && g.balance.brace > .15);
    assert.ok(pos(g, 'head').z < before.z - .04);
    assert.ok(checkWalk(g, 'catch') < -.18);
    tick(g, 65);
    assert.equal(g.mode, 'standing');
    assert.equal(g.cycles, 0);
    assert.equal(g.world.bodies.len(), 15);
    assert.equal(g.world.impulseJoints.len(), 14);
  }
});

test('steady pressure and jitter never grab, deliberate drag keeps the original local point', t => {
  const g = create(t);
  const hit = pickHead(g);
  g.press(hit, g.time);
  for (let i = 0; i < 80; i++) {
    g.step();
    g.pull(hit.point.clone().add(new Vector3(.06 * Math.sin(i), .02, 0)), g.time);
  }
  assert.ok(g.balance.brace > .65 && !g.grab.active);
  const local = vec(g.touch.local);
  const before = pos(g, 'head');
  g.pull(hit.point.clone().add(new Vector3(.46, 0, 0)), g.time);
  assert.equal(g.grab.body, hit.body);
  assert.ok(g.grab.connection.local.distanceTo(local) < 1e-5);
  assert.ok(before.distanceTo(pos(g, 'head')) < 1e-6);
  tick(g, 6);
  g.release(g.time, push);
  assert.equal(g.mode, 'dynamic');
  assert.equal(g.grab.active, false);
  until(g, 'standing');
  assert.equal(g.cycles, 1);
});

test('pressure decays between pokes, clustered pokes provoke defiance and can overwhelm balance', t => {
  const g = create(t);
  const poke = () => {
    g.press(pickHead(g), g.time);
    g.release(g.time, push);
  };
  poke();
  tick(g, 60);
  assert.equal(g.balance.load, 0);
  poke();
  tick(g, 30);
  assert.ok(g.balance.anger > .9);
  g.notice({ x: 0, y: 0, near: true });
  waitForMove(g, 'approach');
  assert.equal(g.cycles, 0);
  g.reset();
  for (let i = 0; i < 3; i++) {
    poke();
    tick(g, 7);
  }
  assert.equal(g.mode, 'dynamic');
  until(g, 'standing');
  assert.equal(g.cycles, 1);
  assert.equal(g.balance.anger, 0);
  assert.ok(g.wary > 0);
});

test('cancellation and reset clear pending grip, a light touch during recovery does not topple him', t => {
  const g = create(t);
  g.press(pickHead(g), g.time);
  g.cancel();
  tick(g, 8);
  assert.ok(!g.touch && !g.grab.active && !g.feet.move);
  g.knock(pickHead(g), push);
  until(g, 'rising');
  const head = part(g, 'head');
  g.press({ body: head, point: vec(head.translation()) }, g.time);
  tick(g, 5);
  g.release(g.time, push);
  until(g, 'standing');
  assert.equal(g.cycles, 1);
  g.press(pickHead(g), g.time);
  g.reset();
  assert.ok(!g.touch && !g.balance.catchStep && !g.balance.load && !g.balance.temper);
});
