import { Quaternion, Vector3 } from 'three';
import { strides } from './footwork.js';
import { RIG_JOINTS, RIG_PARTS } from '../goblin-rig.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const pitch = angle => new Quaternion().setFromAxisAngle(X, angle);
const roll = angle => new Quaternion().setFromAxisAngle(Z, angle);
const vector = v => new Vector3().copy(v);
const rotation = body => new Quaternion().copy(body.rotation());
export function ease(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// All pose rotations are local to the joint, except the pelvis. Respect the
// rig's X hinges. The spherical head visual handles yaw about its center.
function pose(lean, bend, neck, knee, arms) {
  const local = { pelvis: pitch(lean), spine: pitch(bend), neck: pitch(neck) };
  for (const [id, side] of [['L', 1], ['R', -1]]) {
    const [spread, lift, curl, twist = 0] = arms(side);
    local['shoulder' + id] = roll(side * spread)
      .multiply(new Quaternion().setFromAxisAngle(Y, twist)).multiply(pitch(-lift));
    local['elbow' + id] = pitch(-curl);
    local['wrist' + id] = pitch(0);
    // Flat feet with the hips behind the ankles during the deep squat.
    const ankle = Math.min(knee / 2, .38);
    local['hip' + id] = pitch(ankle - knee - lean);
    local['knee' + id] = pitch(knee);
    local['ankle' + id] = pitch(-ankle);
  }
  return local;
}

export function standing({ time, idle, headPitch, attention, guard, taunt, recoil, balance }, crouch = 0) {
  const breath = Math.sin(time * 3);
  const { flinch, brace, anger } = balance;
  const lean = Math.max(recoil, .86 * flinch);
  const cover = Math.max(guard, brace * .72);
  return pose(-.14 * lean + .08 * anger, .05 + .04 * breath + .16 * cover - .14 * lean,
    -.07 - headPitch - (attention ? .025 : .1) * taunt - .08 * flinch, .22 + .07 * breath + .32 * cover + .38 * lean + crouch,
    side => {
      const wave = side === (idle % 10.4 < 5.2 ? 1 : -1) ? taunt : 0;
      return [
        .28 + wave * 1.12 + .61 * recoil - .26 * cover +
          flinch * (side === balance.side ? .22 : .8),
        .04 * breath + 1.54 * cover + .12 * wave,
        .32 + .07 * breath + 1.04 * cover + .58 * anger + wave * (1.14 + .38 * Math.sin(time * 13)),
        side * 1.02 * wave
      ];
    });
}

// Two equal 40 cm links on rig v1. Solve each knee from the ankle
// target. The supporting ankle stays over its contact patch. The swing
// foot can point down once the ankle reaches its flexion limit.
function walk(game, move) {
  const { swing, planted, moving, z, lift } = strides(move);
  const local = standing(game);
  const weight = ease(move.t * move.steps) * ease((1 - move.t) * move.steps);
  const restHeight = .8 * local.kneeL.w; // cos(half knee angle) on the X hinge
  const height = restHeight + weight * (.774 + .009 * lift - restHeight);
  // Bank toward the support side around its hip, not around the root.
  const stanceX = swing === 'L' ? -.16 : .16;
  const bank = -.05 * Math.sign(stanceX) * lift;
  local.pelvis.premultiply(roll(bank));
  const hip = new Vector3(stanceX, -.1, 0).applyQuaternion(local.pelvis);
  for (const id of ['L', 'R']) {
    const free = id === swing;
    const dz = (free ? moving : planted) - z;
    const ankleLift = move.kind === 'catch' ? .155 : .122;
    const length = height - (free ? ankleLift * lift : 0);
    const bend = Math.acos(Math.min(1, Math.hypot(length, dz) / .8));
    const angle = -Math.atan2(dz, length);
    local['hip' + id] = local.pelvis.clone().invert().multiply(pitch(angle - bend));
    local['knee' + id] = pitch(2 * bend);
    local['ankle' + id] = pitch(Math.max(-.4, -angle - bend));
    local['shoulder' + id].multiply(pitch(dz * 2.5 * (1 - Math.max(game.guard, game.balance.brace))));
  }
  local.spine.multiply(pitch(Math.sign(move.to.z - move.from.z) * weight * .046));
  return groundedPose(local, new Vector3(move.from.x + stanceX - hip.x, 0, z - hip.z), 0);
}

// Step out with the foot on the pull side, then bring the other foot in.
// The ankle hinges cannot roll independently. Solve around the grounded
// edge of each boot so it can rock without sliding its contact point.
function sidestep(game, move) {
  const local = standing(game);
  const dx = move.to.x - move.from.x;
  const shift = dx * ease(move.t);
  const weight = Math.sin(Math.PI * move.t) ** 2;
  const rest = .8 * local.kneeL.w;
  const height = Math.max(.747, rest + (.755 - rest) * weight);
  const hip = new Vector3(0, -.1, 0).applyQuaternion(local.pelvis);
  for (const [id, sign] of [['L', 1], ['R', -1]]) {
    const leading = sign === Math.sign(dx);
    const phase = Math.max(0, Math.min(1, 2 * move.t - (leading ? 0 : 1)));
    const offset = dx * ease(phase) - shift;
    const lift = .115 * Math.sin(Math.PI * phase) ** 2;
    // Centre of ankle to sole = .22 m, half boot width = .13 m.
    const h = height + .22 - lift, edge = Math.sign(offset) * .13;
    const drop = Math.sqrt(h * h + offset * offset - 2 * offset * edge);
    const tilt = Math.atan2(offset - edge, h) + Math.atan2(edge, drop);
    const bend = Math.acos(Math.min(1, (drop - .22) / .8));
    local['hip' + id] = local.pelvis.clone().invert().multiply(roll(tilt)).multiply(pitch(-bend));
    local['knee' + id] = pitch(2 * bend);
    local['ankle' + id] = pitch(-Math.min(.4, bend));
    local['shoulder' + id].premultiply(roll(sign * weight * (leading ? .18 : .86)));
  }
  return groundedPose(local, new Vector3(move.from.x + shift, 0, move.from.z - hip.z), 0);
}

function dodge(game, move) {
  const t = move.t;
  const flight = Math.max(0, Math.min(1, (t - .22) / .51));
  const takeoff = ease(t / .12) * ease((.22 - t) / .1);
  const landing = ease((t - .73) / .11) * ease((1 - t) / .16);
  const arc = 4 * flight * (1 - flight);
  const local = standing(game, .72 * (takeoff + landing) + .4 * arc);
  const center = move.from.clone().lerp(move.to, flight);
  const attitude = Math.sign(move.to.x - move.from.x) * arc;
  local.shoulderL.premultiply(roll(.38 * arc - .22 * attitude));
  local.shoulderR.premultiply(roll(-.38 * arc - .22 * attitude));
  const parts = groundedPose(local, center);
  // Ballistic flight between the push-off and landing poses.
  const height = 9.81 * (move.duration * .51) ** 2 * arc / 8;
  for (const { position } of Object.values(parts)) position.y += height;
  return parts;
}

export function upright(game, move) {
  if (!move) return groundedPose(standing(game), game.origin);
  if (move.kind === 'sidestep') return sidestep(game, move);
  return move.kind === 'dodge' ? dodge(game, move) : walk(game, move);
}

export function fallenPose(rig) {
  const pelvis = rig.byId.get('pelvis').body;
  const local = { pelvis: rotation(pelvis) };
  for (const { id, parent, child } of RIG_JOINTS) {
    local[id] = rotation(rig.byId.get(parent).body).invert().multiply(rotation(rig.byId.get(child).body));
  }
  const prone = Z.clone().applyQuaternion(rotation(rig.byId.get('torso').body)).y < 0;
  return { local, prone, origin: vector(pelvis.translation()) };
}

function blend(a, b, t) {
  const result = {};
  for (const key of Object.keys(a)) result[key] = a[key].clone().slerp(b[key], t);
  return result;
}

export function rise(start, t, idle) {
  // Belly down: push off the ground. Back down: curl up into a sitting pose.
  // Both routes gather the feet, then extend the knees over planted soles.
  const brace = start.prone
    ? pose(.94, .16, -.37, 1.94, () => [.32, 1.02, .38])
    : pose(-.46, .29, .39, 1.54, () => [.55, -.25, .48]);
  const squat = pose(.46, .18, -.35, 1.68, () => [.38, 1.18, .24]);
  if (t < .42) return blend(start.local, brace, ease(t / .42));
  if (t < .65) return blend(brace, squat, ease((t - .42) / .23));
  return blend(squat, idle, ease((t - .65) / .35));
}

// Exact vertical support extent for the three collider shapes in rig v1.
function bottom(shape, position, q) {
  const up = Y.clone().applyQuaternion(q.clone().invert());
  if (shape.type === 'cuboid') {
    const h = shape.half;
    return position.y - Math.abs(up.x) * h.x - Math.abs(up.y) * h.y - Math.abs(up.z) * h.z;
  }
  return position.y - shape.radius - (shape.half ?? 0) * Math.abs(up.y);
}

export function groundedPose(local, origin, plant = 1) {
  const parts = { pelvis: { position: new Vector3(), q: local.pelvis } };
  for (const { parent, child, id, anchorA, anchorB } of RIG_JOINTS) {
    const a = parts[parent], q = a.q.clone().multiply(local[id]);
    const position = a.position.clone().add(vector(anchorA).applyQuaternion(a.q))
      .sub(vector(anchorB).applyQuaternion(q));
    parts[child] = { position, q };
  }
  let floor = Infinity;
  for (const { id, shape } of RIG_PARTS) {
    const { position, q } = parts[id];
    floor = Math.min(floor, bottom(shape, position, q));
  }
  const shift = new Vector3(origin.x, -floor, origin.z + plant * (.08 - parts.footL.position.z));
  for (const { position } of Object.values(parts)) position.add(shift);
  return parts;
}
