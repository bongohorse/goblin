import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { Scene, Vector3 } from 'three';
import { character } from '../src/living/character.js';
import { LivingGoblin } from '../src/living/goblin.js';
import { planRecovery } from '../src/living/recovery.js';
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

test('three unreset falls cover both torso orientations, guard memory and grounded joint poses', t => {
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
    for (let i = 0; g.mode === 'rising' && i < 138; i++) {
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

test('a slow sideways pull lets the leading foot step out and the trailing foot follow', t => {
  const g = create(t);
  for (const sign of [-1, 1]) {
    g.reset();
    tick(g, 25);
    const hit = pickHead(g);
    g.press(hit, g.time);
    let first = null;
    const support = new Map();
    for (let i = 1; i <= 42; i++) {
      g.pull(hit.point.clone().add(new Vector3(sign * .44 * i / 42, 0, 0)), g.time + 1 / 60);
      g.step();
      grounded(g);
      assert.ok(g.touch && !g.grab.active);
      for (const [id, side] of [['footL', 1], ['footR', -1]]) {
        const { body, collider } = g.rig.byId.get(id);
        if (g.floor.contactCollider(collider, 1).distance < .001) continue;
        first ??= side;
        const other = part(g, side === 1 ? 'footR' : 'footL');
        const edge = vec(worldAnchor(other, { x: .13 * side, y: -.10, z: 0 }));
        if (!support.has(other)) support.set(other, edge);
        assert.ok(Math.abs(edge.y) < 1e-5 && edge.distanceTo(support.get(other)) < 1e-5);
        assert.ok(body.isKinematic());
      }
    }
    assert.equal(first, sign);
    assert.equal(support.size, 2);
    // Letting the pointer return to its start must not create a reverse throw.
    g.pull(hit.point, g.time + 1 / 60, true);
    g.release(g.time + 1 / 60, push);
    assert.equal(g.mode, 'standing');
    assert.ok(Math.abs(pos(g, 'pelvis').x - sign * .28) < .001);
    assert.ok(Math.abs(pos(g, 'pelvis').z) < .02);
  }
});

test('a flick outruns the sidestep and keeps the grip, then free hands reach for it', t => {
  const g = create(t);
  tick(g, 25);
  const hit = pickHead(g);
  g.press(hit, g.time);
  const local = vec(g.touch.local);
  for (let i = 1; i <= 3; i++) {
    g.pull(hit.point.clone().add(new Vector3(.44 * i / 3, 0, 0)), g.time + 1 / 60);
    g.step();
  }
  assert.ok(g.grab.active && !g.feet.move);
  assert.ok(g.grab.connection.local.distanceTo(local) < 1e-5);
  const distance = () => Math.min(...['handL', 'handR'].map(id => pos(g, id).distanceTo(g.grab.anchor())));
  const before = distance();
  for (let i = 1; i <= 120; i++) {
    g.pull(hit.point.clone().add(new Vector3(.44, Math.min(1.6, i * .06), 0)), g.time + 1 / 60);
    g.step();
  }
  assert.ok(distance() < before - .45 && distance() < .6);
  assert.equal(g.reflexes.strength, 0);
  g.release(g.time, push);
  tick(g, 26);
  assert.ok(g.reflexes.strength > .25);
  until(g, 'standing');
  assert.equal(g.reflexes, null);
  g.hold(pickHead(g), g.time);
  tick(g, 20);
  g.reset();
  assert.ok(!g.reflexes && !g.grab.active && !g.feet.move);
  assert.equal(g.world.bodies.len(), 15);
  assert.equal(g.world.impulseJoints.len(), 14);
});

function bearsLoad(g, id) {
  let loaded = false;
  g.world.contactPair(g.floor, g.rig.byId.get(id).collider, manifold => {
    for (let i = 0; i < manifold.numContacts(); i++) {
      if (manifold.contactImpulse(i) > 0) loaded = true;
    }
  });
  return loaded;
}

test('protective reach loads a hand before the head across idle, wave and walking falls', t => {
  const g = create(t);
  let cases = 0, saves = 0, gap = 0;
  for (const phase of [0, 10, 20, 30, 50, 80, 100, 130, 160, 195, 230, 240, 253, 280, 310, 350, 380, 420, 460, 490]) {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.reset();
      tick(g, phase);
      g.knock({ body: part(g, 'head'), point: pos(g, 'head') }, new Vector3(x, 0, z));
      let hand = Infinity, head = Infinity;
      for (let i = 0; i < 600 && g.mode === 'dynamic'; i++) {
        g.step();
        if (hand === Infinity && (bearsLoad(g, 'handL') || bearsLoad(g, 'handR'))) hand = i;
        if (head === Infinity && bearsLoad(g, 'head')) head = i;
        for (const { spec } of g.rig.joints.values()) {
          const a = worldAnchor(part(g, spec.parent), spec.anchorA);
          const b = worldAnchor(part(g, spec.child), spec.anchorB);
          gap = Math.max(gap, vec(a).distanceTo(b));
        }
      }
      cases++;
      if (hand < head) saves++;
      assert.equal(g.mode, 'rising', 'settle after ' + [phase, x, z]);
    }
  }
  t.diagnostic(`${saves}/${cases} hands first, worst joint gap ${gap.toFixed(4)} m`);
  assert.ok(saves >= .9 * cases);
  assert.ok(gap < .04);
});

test('reflex impulses move the limbs without adding net linear momentum', t => {
  const g = create(t);
  const momentum = () => {
    const total = new Vector3();
    for (const { body } of g.rig.byId.values()) total.addScaledVector(body.linvel(), body.mass());
    return total;
  };
  const react = () => {
    const before = momentum();
    const hand = vec(part(g, 'handR').linvel());
    g.reflexes.update(g.rig, g.grab, 1 / 60);
    assert.ok(hand.distanceTo(part(g, 'handR').linvel()) > .001);
    assert.ok(momentum().distanceTo(before) < 1e-5);
  };
  g.hold(pickHead(g), g.time);
  tick(g, 14);
  react();
  g.reset();
  g.knock(pickHead(g), push);
  tick(g, 12);
  react();
});

test('sidesteps and subsequent dodges share the same lateral bounds', t => {
  const g = create(t);
  const hit = pickHead(g);
  g.press(hit, g.time);
  g.pull(hit.point.clone().add(new Vector3(.2, 0, 0)), g.time + .04, true);
  g.release(g.time + .04, push);
  tick(g, 35);
  assert.ok(Math.abs(pos(g, 'pelvis').x - .28) < .001);
  g.notice({ x: -.6, y: 0, near: true });
  waitForMove(g, 'dodge');
  tick(g, 40);
  assert.ok(Math.abs(pos(g, 'pelvis').x - .74) < .001);
});

function startRecovery(t, frame, x, z) {
  const g = create(t);
  g.reset();
  tick(g, frame);
  g.knock({ body: part(g, 'head'), point: pos(g, 'head') }, new Vector3(x, 0, z));
  until(g, 'rising');
  return g;
}

test('recovery uses the loaded palm, plants the opposite boot and brings the other boot in', t => {
  const cases = [[0, 1, 0], [50, -1, 0], [0, 0, 1], [0, 0, -1], [310, -1, 0]];
  const routes = new Set(), arms = new Set();
  for (const input of cases) {
    const g = startRecovery(t, ...input);
    const { route, arm, foot, palm, load, origin } = g.recovery;
    routes.add(route);
    arms.add(arm);
    const opposite = arm === 'L' ? 'R' : 'L';
    assert.equal(foot, 'foot' + opposite);
    assert.ok(bearsLoad(g, 'hand' + arm));
    assert.ok(load[arm] >= load[opposite] && load[arm] > 0);
    const gap = id => g.floor.contactCollider(g.rig.byId.get(id).collider, 4).distance;
    const planted = origin.clone().add(new Vector3(arm === 'L' ? -.16 : .16, 0, .08));
    planted.y = .10;
    const initial = new Map([...g.rig.byId.keys()].map(id => [id, pos(g, id)]));
    let supported = 0, both = 0;
    for (let i = 0; i < 138 && g.mode === 'rising'; i++) {
      g.step();
      grounded(g);
      for (const [id, { body }] of g.rig.byId) {
        if (!i) assert.ok(initial.get(id).distanceTo(body.translation()) < .02, id);
        assert.ok(vec(body.angvel()).length() < 15, 'no rotation spike at ' + id);
      }
      if (g.riseProgress < .46) continue;
      assert.ok(pos(g, foot).distanceTo(planted) < 1e-5);
      if (g.riseProgress < .64) {
        assert.ok(pos(g, 'hand' + arm).distanceTo(palm) < 1e-5);
        assert.ok(Math.abs(gap('hand' + arm)) < 1e-5);
        assert.ok(gap('foot' + arm) > .03);
        supported++;
      }
      if (g.riseProgress >= .81) {
        assert.ok(Math.abs(gap('foot' + arm)) < 1e-5);
        assert.ok(gap('hand' + arm) > .1);
        both++;
      }
    }
    assert.ok(supported >= 20 && both >= 20);
    assert.equal(g.mode, 'standing');
    assert.equal(g.cycles, 1);
    assert.equal(g.recovery, null);
  }
  assert.deepEqual(routes, new Set(['front', 'back', 'left', 'right']));
  assert.equal(arms.size, 2);
});

test('with neither hand loaded the lower hand becomes the support candidate', t => {
  const g = create(t);
  for (const [frame, arm] of [[140, 'R'], [450, 'L']]) {
    g.reset();
    tick(g, frame);
    const plan = planRecovery(g);
    assert.deepEqual(plan.load, { L: 0, R: 0 });
    assert.equal(plan.arm, arm);
  }
});

test('a fresh grip during palm support inherits the pose, cancels the rise and can be reset', t => {
  const g = startRecovery(t, 0, 1, 0);
  tick(g, 65);
  const hand = part(g, 'hand' + g.recovery.arm);
  assert.ok(vec(hand.translation()).distanceTo(g.recovery.palm) < 1e-5);
  const head = part(g, 'head'), point = vec(head.translation()), velocity = vec(head.linvel());
  g.press({ body: head, point }, g.time);
  g.pull(point.clone().add(new Vector3(.2, 0, 0)), g.time + 1 / 60);
  assert.equal(g.mode, 'dynamic');
  assert.equal(g.recovery, null);
  assert.ok(vec(head.translation()).distanceTo(point) < 1e-5);
  assert.ok(vec(head.linvel()).distanceTo(velocity) < 1e-5);
  tick(g, 30);
  assert.equal(g.cycles, 0);
  g.release(g.time, push);
  until(g, 'rising');
  g.reset();
  assert.equal(g.riseProgress, 0);
  assert.equal(g.recovery, null);
  assert.equal(g.cycles, 0);
  assert.equal(g.world.bodies.len(), 15);
  assert.equal(g.world.impulseJoints.len(), 14);
});
