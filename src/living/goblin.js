import R from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { createGoblinRig } from '../goblin-rig.js';
import { ContactGrab } from '../grab.js';
import { ease, groundedPose, standing, upright } from './motion.js';
import { planRecovery, recoveryProgress, rise } from './recovery.js';
import { Balance, Touch } from './contact.js';
import { Footwork } from './footwork.js';
import { RagdollReflexes } from './reflexes.js';

const dt = 1 / 60;
const length = v => Math.hypot(v.x, v.y, v.z);
const approach = (a, b) => a + (b - a) * .17;

export class LivingGoblin {
  constructor() {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = dt;
    // The entire playable space is an unobstructed plane. No props, walls
    // or invisible boundaries to drag through while getting up.
    this.floor = this.world.createCollider(new R.ColliderDesc(new R.HalfSpace({ x: 0, y: 1, z: 0 })).setFriction(.9));
    this.rig = createGoblinRig(R, this.world);
    // Reduce joint stretch on impact for this connected island only.
    this.rig.byId.get('torso').body.setAdditionalSolverIterations(2);
    this.grab = new ContactGrab(this.world, R);
    this.reset();
  }

  reset() {
    this.grab.cancel('reset');
    this.reflexes = null;
    this.touch = null;
    this.balance = new Balance();
    this.headYaw = this.headPitch = 0;
    this.time = this.idle = this.quiet = this.cycles = this.wary = 0;
    this.guard = this.taunt = this.recoil = this.lookX = this.lookY = 0;
    this.attention = this.nudged = this.recovery = null;
    this.origin = new Vector3();
    this.feet = new Footwork(this.origin);
    this.mode = 'standing';
    this.setDynamic(false);
    this.drive(groundedPose(standing(this), this.origin), true);
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  setDynamic(dynamic) {
    for (const { body } of this.rig.byId.values()) {
      body.setBodyType(dynamic ? R.RigidBodyType.Dynamic : R.RigidBodyType.KinematicPositionBased, true);
    }
  }

  drive(parts, reset = false) {
    for (const [id, { body }] of this.rig.byId) {
      const { position, q } = parts[id];
      if (reset) {
        body.setTranslation(position, true);
        body.setRotation(q, true);
        body.setLinvel(new Vector3(), true);
        body.setAngvel(new Vector3(), true);
      }
      body.setNextKinematicTranslation(position);
      // When crossing pose boundaries, Rapier can infer a fast spin
      // from equivalent rotations q and -q. Keep the nearest sign.
      const prev = body.rotation();
      const flip = q.x * prev.x + q.y * prev.y + q.z * prev.z + q.w * prev.w < 0;
      body.setNextKinematicRotation(flip ? { x: -q.x, y: -q.y, z: -q.z, w: -q.w } : q);
    }
  }

  // Direct collider tests include assisted bodies before a dynamic handoff.
  pick(origin, direction) {
    const ray = new R.Ray(origin, direction);
    let hit = null;
    for (const { body, collider } of this.rig.byId.values()) {
      const distance = collider.castRay(ray, 80, true);
      if (distance >= 0 && (!hit || distance < hit.distance)) {
        hit = { body, distance, point: new Vector3().copy(ray.pointAt(distance)) };
      }
    }
    return hit;
  }

  releasePose() {
    if (this.mode !== 'dynamic') this.setDynamic(true);
    this.mode = 'dynamic';
    this.reflexes = new RagdollReflexes();
    this.touch = null;
    this.balance = new Balance();
    this.feet.cancel();
    this.recovery = this.nudged = null;
    this.quiet = this.taunt = this.guard = this.recoil = 0;
  }

  press(hit, now) {
    if (this.mode === 'dynamic') return this.hold(hit, now);
    this.feet.danger = null;
    const upright = this.mode === 'standing';
    const resistance = upright ? .28 + .07 * this.balance.anger : .12;
    this.touch = new Touch(hit, now, resistance);
    if (upright) this.balance.poke(this, hit);
    return true;
  }

  pull(point, now, final = false) {
    const touch = this.touch;
    if (touch) {
      const offset = point.clone().sub(touch.origin);
      if (this.mode === 'standing') {
        this.balance.lateral = Math.abs(offset.x) > Math.abs(offset.y) ? offset.x : 0;
        // A slow pull lets the feet catch up. A flick outruns them.
        const covered = this.feet.covered(touch);
        if (offset.x * covered > 0) {
          offset.x = Math.sign(offset.x) * Math.max(0, Math.abs(offset.x) - Math.abs(covered));
        }
      }
      const amount = offset.length() / touch.resistance;
      this.balance.pull = Math.min(1, amount);
      if (amount < 1) return;
      this.hold(touch.currentHit(), touch.start);
    }
    this.grab.move(point, now, final);
  }

  release(now, direction) {
    const touch = this.touch;
    this.touch = null;
    this.balance.pull = 0;
    if (touch && this.balance.load >= 1 && this.mode === 'standing') {
      this.knock(touch.currentHit(), direction);
    } else this.grab.release(now);
  }

  cancel() {
    if (this.touch) this.balance.catchStep = false;
    this.touch = null;
    this.balance.pull = 0;
    this.grab.cancel('cancel');
  }

  hold({ body, point }, now) {
    this.releasePose();
    return this.grab.begin(body, point, now, 2);
  }

  knock({ body, point }, direction) {
    this.grab.cancel('knock');
    this.releasePose();
    body.applyImpulseAtPoint(direction.clone().normalize().multiplyScalar(5.5), point, true);
  }

  notice(target) {
    // A provoked goblin stands his ground. A recent fall takes priority.
    const defiant = !this.wary && this.balance.anger > .5;
    if (this.mode === 'standing' && !this.touch && !defiant && target.near && !this.attention?.near) {
      this.feet.notice(this.time, target.x);
    }
    this.attention = target;
  }

  nudge() {
    if (this.mode === 'standing' && this.nudged === null) {
      this.nudged = this.time;
      this.wary = Math.max(this.wary, 3.5);
      this.feet.stopWalking();
      this.feet.ready = this.time + .62;
    }
  }

  settle() {
    if (this.grab.active) return;
    let grounded = false;
    for (const { body, collider } of this.rig.byId.values()) {
      if (length(body.linvel()) > .48 || length(body.angvel()) > 1.65) {
        this.quiet = 0;
        return;
      }
      if (!grounded) {
        this.world.contactPair(this.floor, collider, manifold => {
          if (manifold.numSolverContacts() > 0) grounded = true;
        });
      }
    }
    this.quiet = grounded ? this.quiet + dt : 0;
    if (this.quiet < .42) return;
    this.recovery = planRecovery(this);
    this.origin.copy(this.recovery.origin);
    this.setDynamic(false);
    this.mode = 'rising';
    this.reflexes = null;
  }

  animate() {
    const active = this.mode === 'standing';
    const target = active && this.attention;
    this.idle += dt;
    this.wary = Math.max(0, this.wary - dt);
    this.lookX = approach(this.lookX, target ? target.x : .55 * Math.sin(this.time * 1.9));
    this.lookY = approach(this.lookY, target ? target.y : .3 * Math.sin(this.time * 2.4));
    // Briefly cover up on every device. During the next few seconds a
    // fresh approach can trigger the same reflex again.
    const threat = active && (this.wary > 6.7 || (target?.near && this.wary > 0));
    this.guard = approach(this.guard, threat ? 1 : 0);
    const move = active && this.feet.update(this);
    const wave = this.idle % 5.2;
    const invite = active && !move && !this.touch && this.balance.brace < .05 && !this.wary && !target?.near && this.nudged === null;
    this.taunt = approach(this.taunt, invite ? ease((wave - 1.6) / .4) * ease((3.45 - wave) / .4) : 0);
    if (this.nudged !== null) {
      const t = this.time - this.nudged;
      this.recoil = ease(t / .12) * ease((.62 - t) / .5);
      if (t >= .62) this.nudged = null;
    }
    if (active) return this.drive(upright(this, move));
    const idle = standing(this);

    const t = this.riseProgress;
    this.drive(rise(this.recovery, t, idle));
    if (t >= 1) {
      this.mode = 'standing';
      this.recovery = null;
      this.cycles++;
      this.feet.landed(this.time, this.origin);
      this.wary = 8;
      this.idle = 0;
    }
  }

  get riseProgress() {
    return this.recovery ? recoveryProgress(this.recovery, this.time) : 0;
  }

  step() {
    this.time += dt;
    this.balance.step(dt, !!this.touch);
    // Let the eyes acquire the target before the neck follows. Release
    // visual yaw smoothly while physics takes over the head.
    const tracking = this.mode === 'standing' && this.attention;
    this.headYaw += ((tracking ? .32 * this.lookX : 0) - this.headYaw) * .085;
    this.headPitch += ((tracking ? .18 * this.lookY : 0) - this.headPitch) * .085;
    if (this.mode === 'dynamic') {
      if (this.grab.active) this.grab.step(dt);
      this.reflexes.update(this.rig, this.grab, dt);
    } else this.animate();
    this.world.step();
    if (this.mode === 'dynamic') this.settle();
  }

  dispose() {
    this.grab.cancel('dispose');
    this.world.free();
  }
}
