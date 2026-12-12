import { Quaternion, Vector3 } from 'three';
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
// rig's X hinges, including the neck. Sideways tracking lives in the eyes.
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

export function standing({ time, idle, lookY, guard, taunt, recoil }) {
  const breath = Math.sin(time * 3);
  return pose(-.14 * recoil, .05 + .04 * breath + .16 * guard - .14 * recoil,
    -.07 - .22 * lookY - .1 * taunt, .22 + .07 * breath + .32 * guard + .38 * recoil,
    side => {
      const wave = side === (idle % 10.4 < 5.2 ? 1 : -1) ? taunt : 0;
      return [
        .28 + wave * 1.12 + .61 * recoil - .26 * guard,
        .04 * breath + 1.54 * guard + .12 * wave,
        .32 + .07 * breath + 1.04 * guard + wave * (1.14 + .38 * Math.sin(time * 13)),
        side * 1.02 * wave
      ];
    });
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
