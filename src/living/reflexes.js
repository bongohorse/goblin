import { MathUtils, Vector3 } from 'three';
import { worldAnchor } from '../goblin-rig.js';

const vec = v => new Vector3().copy(v);

// Internal muscle effort. Apply both halves at the same world point so
// reaching cannot accelerate the whole ragdoll or anchor it to the floor.
function reach(torso, hand, target, strength, dt) {
  const palm = hand.translation();
  const relative = vec(hand.linvel()).sub(torso.velocityAtPoint(palm));
  const impulse = target.sub(palm).multiplyScalar(68).addScaledVector(relative, -7)
    .clampLength(0, 26).multiplyScalar(strength * dt);
  hand.applyImpulse(impulse, true);
  torso.applyImpulseAtPoint(impulse.negate(), palm, true);
}

export class RagdollReflexes {
  constructor() {
    this.strength = 0;
    this.age = this.held = 0;
    this.direction = new Vector3();
  }

  // Reach for the actual point on the moving body, even if the pointer
  // has pulled the spring far beyond arm's length. Spare the held arm.
  resist(rig, grab, dt) {
    this.held += dt;
    const torso = rig.byId.get('torso').body;
    const id = rig.byBody.get(grab.body.handle).spec.id;
    const grip = grab.anchor();
    const forward = new Vector3(0, 0, 1).applyQuaternion(torso.rotation());
    const across = new Vector3(1, 0, 0).applyQuaternion(torso.rotation());
    for (const [arm, side] of [['L', 1], ['R', -1]]) {
      if (id.endsWith(arm) && (id.includes('Arm') || id.startsWith('hand'))) continue;
      const shoulder = vec(worldAnchor(torso, rig.joints.get('shoulder' + arm).spec.anchorA));
      const target = grip.clone().addScaledVector(across, side * .15).addScaledVector(forward, .16);
      const offset = target.sub(shoulder).clampLength(0, .8);
      const effort = MathUtils.smoothstep(this.held, .05, .26) * (.8 + .17 * side * Math.sin(this.held * 9));
      reach(torso, rig.byId.get('hand' + arm).body, offset.add(shoulder), effort, dt);
    }
  }

  update(rig, grab, dt) {
    if (grab.active) return this.resist(rig, grab, dt);
    this.held = 0;
    const body = id => rig.byId.get(id).body;
    const head = body('head'), torso = body('torso');
    const top = head.translation(), chest = torso.translation();
    const velocity = head.linvel();
    const ahead = vec(top).sub(body('pelvis').translation()).addScaledVector(velocity, .2);
    ahead.y = 0;
    const tilt = ahead.length();
    const danger = Math.max(tilt, -velocity.y * .32);
    // On a high throw, save the brief reach for the descent.
    const high = top.y + .7 * velocity.y - .5 * 9.81 * .7 ** 2 > .48;
    if (!this.age && (danger < .23 || high)) return;
    this.age += dt;
    const fade = 1 - MathUtils.smoothstep(this.age, .58, .92);
    this.strength = fade * MathUtils.smoothstep(this.age, 0, .13)
      * MathUtils.smoothstep(chest.y, .31, .75);
    if (!this.strength) {
      // Dissipate residual limb swing relative to the trunk after landing.
      if (chest.y < .95) {
        for (const id of ['handL', 'handR', 'footL', 'footR']) {
          const limb = body(id);
          const p = limb.translation();
          const drag = vec(torso.velocityAtPoint(p)).sub(limb.linvel())
            .multiplyScalar(3).clampLength(0, 5).multiplyScalar(dt);
          limb.applyImpulse(drag, true);
          torso.applyImpulseAtPoint(drag.negate(), p, true);
        }
      }
      return;
    }

    if (tilt > .08) this.direction.lerp(ahead.normalize(), .24);
    // Resist the neck folding under the head's momentum.
    const axis = new Vector3(1, 0, 0).applyQuaternion(torso.rotation());
    const up = new Vector3(0, 1, 0);
    const bend = up.clone().applyQuaternion(torso.rotation()).cross(up.applyQuaternion(head.rotation())).dot(axis);
    const speed = vec(head.angvel()).sub(torso.angvel()).dot(axis);
    const torque = MathUtils.clamp(-12 * bend - 1.5 * speed, -4, 4);
    axis.multiplyScalar(torque * this.strength * dt);
    head.applyTorqueImpulse(axis, true);
    torso.applyTorqueImpulse(axis.negate(), true);
    const across = new Vector3(1, 0, 0).applyQuaternion(torso.rotation());
    const predicted = top.y + Math.min(0, velocity.y) * .16;
    const reachAhead = MathUtils.smoothstep(predicted, .7, 1.82);
    for (const [id, side] of [['L', 1], ['R', -1]]) {
      const shoulder = worldAnchor(torso, rig.joints.get('shoulder' + id).spec.anchorA);
      const target = vec(shoulder).addScaledVector(this.direction, .12 + .51 * reachAhead)
        .addScaledVector(across, side * .16);
      target.y = Math.max(.115, shoulder.y - .89 + .42 * reachAhead);
      reach(torso, body('hand' + id), target, this.strength, dt);
    }
  }
}
