import { MathUtils, Quaternion, Vector3 } from 'three';
import { RIG_JOINTS } from '../goblin-rig.js';
import { ease, groundedPose, pitch, pose, roll } from './motion.js';

const down = new Vector3(0, -1, 0);
const up = new Vector3(0, 1, 0);
const vec = v => new Vector3().copy(v);

// Read the last dynamic solver step before changing any body type.
// A geometric touch alone does not tell us which arm carried weight.
function handLoad(game, arm) {
  let load = 0;
  const { collider } = game.rig.byId.get('hand' + arm);
  game.world.contactPair(game.floor, collider, manifold => {
    for (let i = 0; i < manifold.numContacts(); i++) load += manifold.contactImpulse(i);
  });
  return load;
}

export function planRecovery(game) {
  const part = id => game.rig.byId.get(id).body;
  const rotation = id => new Quaternion().copy(part(id).rotation());
  const local = { pelvis: rotation('pelvis') };
  for (const { id, parent, child } of RIG_JOINTS) {
    local[id] = rotation(parent).invert().multiply(rotation(child));
  }
  const floor = down.clone().applyQuaternion(rotation('torso').invert());
  const prone = floor.z > 0;
  const route = Math.abs(floor.x) > Math.abs(floor.z)
    ? (floor.x > 0 ? 'left' : 'right') : (prone ? 'front' : 'back');
  const load = { L: handLoad(game, 'L'), R: handLoad(game, 'R') };
  const left = load.L === load.R
    ? part('handL').translation().y < part('handR').translation().y
    : load.L > load.R;
  const arm = left ? 'L' : 'R';
  const origin = vec(part('pelvis').translation());
  const sign = left ? 1 : -1;
  const foot = left ? 'footR' : 'footL';
  // Replant close to the resting hand, within reach of the folded stance.
  const palm = vec(part('hand' + arm).translation()).sub(origin);
  palm.x = origin.x + sign * MathUtils.clamp(sign * palm.x, .69, .74);
  palm.y = .115;
  palm.z = origin.z + (route === 'front' ? -.38 : MathUtils.clamp(palm.z, -.57, -.44));
  const guide = turn(route, vec(part('head').translation()).sub(origin));
  // Allow extra time to untwist after a sideways throw. Keep the time
  // spent on the planted hand and the final two-foot push consistent.
  const unwind = .32 * MathUtils.smoothstep(local.pelvis.angleTo(guide.pelvis), 1.6, Math.PI);
  const plan = { start: game.time, unwind, local, guide, origin, route, prone, load, arm, foot, palm };
  plan.brace = gather(plan, 0);
  plan.crouch = gather(plan, 1);
  return plan;
}

export function recoveryProgress(plan, now) {
  const elapsed = now - plan.start;
  const turnTime = 1.95 * .46 + plan.unwind;
  return elapsed < turnTime ? .46 * elapsed / turnTime : (elapsed - plan.unwind) / 1.95;
}

function turn(route, delta) {
  if (route === 'front') {
    // When he landed across the camera, lift the chest along the body
    // before facing forward. This avoids sweeping the head in a wide arc.
    delta.y = .79;
    const pelvis = new Quaternion().setFromUnitVectors(up, delta.normalize());
    return { pelvis, spine: pitch(.12), neck: pitch(-.4) };
  }
  // On either side, keep the head on its landing side as the torso rolls up.
  delta.y = .82;
  const pelvis = route === 'back' ? pitch(-.38) : new Quaternion().setFromUnitVectors(up, delta.normalize());
  return { pelvis, spine: pitch(.28), neck: pitch(.39) };
}

function blend(a, b, t) {
  const result = {};
  for (const key of Object.keys(a)) result[key] = a[key].clone().slerp(b[key], t);
  return result;
}

// Shoulder to elbow = .36 m. With a straight wrist the forearm and
// hand add .43 m. Aim the bent chain at the fixed palm centre.
function plantArm(local, plan) {
  const { arm, palm } = plan;
  const parts = planted(local, plan);
  const upper = parts['upperArm' + arm];
  const shoulder = new Vector3(0, .18, 0).applyQuaternion(upper.q).add(upper.position);
  const reach = palm.clone().sub(shoulder);
  const a = .36, b = .43;
  const bend = Math.acos(MathUtils.clamp((reach.lengthSq() - a * a - b * b) / (2 * a * b), -1, 1));
  const offset = Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
  const aim = new Quaternion().setFromUnitVectors(down, reach.normalize());
  local['shoulder' + arm] = parts.torso.q.clone().invert().multiply(aim).multiply(pitch(offset));
  local['elbow' + arm] = pitch(-bend);
}

function planted(local, plan, weight = 1) {
  const { origin, foot } = plan;
  const parts = groundedPose(local, origin, weight, foot);
  const x = origin.x + (foot === 'footL' ? .16 : -.16);
  const correction = weight * (x - parts[foot].position.x);
  for (const { position } of Object.values(parts)) position.x += correction;
  return parts;
}

function gather(plan, t, transfer = 0) {
  const front = plan.route === 'front';
  const lean = front ? -.18 - .14 * t : -.57 + .30 * t;
  const bank = (.62 - .045 * t) * (1 - transfer);
  const knee = 1.92 - .04 * t - .40 * transfer;
  const angle = MathUtils.lerp(lean, .2, transfer);
  const local = pose(angle, front ? -.12 : .17, front ? .39 : .24, knee, () => [.48, 1.15, .28]);
  const { arm } = plan;
  const sign = arm === 'L' ? 1 : -1;
  local.pelvis.premultiply(roll(-sign * bank));
  const other = plan.foot.at(-1);
  local['hip' + other] = local.pelvis.clone().invert().multiply(pitch(.38 - knee));
  // Two .40 m links per leg. Banking the .32 m hip span lowers the
  // free hip. Solve its thigh angle for the desired boot clearance.
  const drop = .4 * (Math.cos(.38) + Math.cos(.38 - knee)) - .32 * Math.sin(bank);
  const calf = -1.08 + .13 * t + 1.33 * transfer;
  const lift = (.10 - .02 * t) * (1 - transfer);
  const thigh = -Math.acos(MathUtils.clamp((drop - lift) / .4 - Math.cos(calf), -1, 1));
  const splay = new Quaternion().setFromAxisAngle(up, sign * .29 * (1 - transfer));
  local['hip' + arm] = local.pelvis.clone().invert().multiply(splay).multiply(pitch(thigh));
  local['knee' + arm] = pitch(calf - thigh);
  local['ankle' + arm] = pitch(-Math.max(-.4, calf));
  if (!transfer) plantArm(local, plan);
  return local;
}

export function rise(plan, t, idle) {
  const { local, guide, brace, crouch } = plan;
  if (t < .46) {
    const u = ease(t / .46);
    const turning = blend(local, brace, u);
    for (const id of ['pelvis', 'spine', 'neck']) {
      const a = local[id].clone().slerp(guide[id], u);
      const b = guide[id].clone().slerp(brace[id], u);
      turning[id] = a.slerp(b, u);
    }
    return planted(turning, plan, ease((t - .19) / .27));
  }
  if (t < .64) return planted(gather(plan, ease((t - .46) / .18)), plan);
  // Release the palm, plant the second sole and only then straighten
  // both knees together. The first sole stays put throughout.
  const transfer = ease((t - .64) / .17);
  const legs = gather(plan, 1, transfer);
  const rising = blend(crouch, idle, ease((t - .64) / .36));
  const extend = ease((t - .81) / .19);
  for (const id of ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR']) {
    rising[id] = legs[id].slerp(idle[id], extend);
  }
  return planted(rising, plan);
}
