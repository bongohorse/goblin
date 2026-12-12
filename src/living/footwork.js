import { MathUtils, Vector3 } from 'three';

// Local bounds relative to the last landing, in metres. Only the assisted
// character is confined to this space. Throws can take him anywhere.
const close = .96, far = -.72, side = .74;
const stride = .24;

export class Footwork {
  constructor(origin) {
    this.home = origin.clone();
    this.move = null;
    this.danger = null;
    this.ready = 3.75;
    this.dodgeReady = 0;
  }

  notice(time, x) {
    // One response to an approach. Never keep dodging a stationary pointer.
    if (time < this.dodgeReady || this.danger) return;
    this.danger = { time, x };
    this.stopWalking();
  }

  stopWalking() {
    const m = this.move;
    if (!m || m.kind === 'dodge' || m.kind === 'sidestep') return;
    // Finish the live swing and close the stance. Keep its original timing
    // and destination so a feint cannot change an airborne foot's position.
    const steps = Math.floor(m.steps * m.t) + 2;
    if (steps >= m.steps) return;
    m.to.z = m.from.z + (m.to.z - m.from.z) * (steps - 1) / (m.steps - 1);
    m.duration *= steps / m.steps;
    m.t *= m.steps / steps;
    m.steps = steps;
  }

  update(game) {
    const { time, origin, wary, attention, nudged } = game;
    if (this.move) {
      const m = this.move;
      m.t = Math.min(1, (time - m.start) / m.duration);
      if (m.t < 1) return m;
      origin.copy(m.to);
      this.move = null;
      this.ready = time + (m.kind === 'dodge' || wary || game.balance.anger > .5 ? .35 : 1.25);
    }
    if (nudged !== null) return null;
    const dx = origin.x - this.home.x;
    const dz = origin.z - this.home.z;
    const { lateral, catchStep } = game.balance;
    if (catchStep && Math.abs(lateral) >= .11) {
      game.balance.catchStep = false;
      const shift = MathUtils.clamp(dx + Math.sign(lateral) * .28, -side, side) - dx;
      if (Math.abs(shift) > .05) {
        const step = this.begin('sidestep', time, origin, shift, 0);
        if (game.touch) game.touch.step = step;
        return step;
      }
    }
    if (game.touch) return null;
    if (game.balance.catchStep) {
      game.balance.catchStep = false;
      this.ready = time + 1.25;
      // Use the nearest available foothold. At the rear limit the goblin
      // has to crouch and brace in place.
      if (dz > far + .01) return this.begin('catch', time, origin, 0, -stride);
    }
    if (this.danger) {
      const age = time - this.danger.time;
      if (age < .095) return null;
      const away = this.danger.x >= 0 ? -1 : 1;
      this.danger = null;
      if (age < .85 && dx * away < side - .01) {
        this.dodgeReady = time + 1.65;
        return this.begin('dodge', time, origin, MathUtils.clamp(dx + away * side, -side, side) - dx, 0);
      }
    }
    if (time < this.ready) return null;
    if (wary > 0 && dz > far + .01) return this.begin('retreat', time, origin, 0, far - dz);
    if (!wary && (!attention?.near || game.balance.anger > .5) && dz < close - .01) {
      return this.begin('approach', time, origin, 0, close - dz);
    }
    return null;
  }

  covered(touch) {
    const m = touch.step;
    return m ? (m.to.x - m.from.x) * MathUtils.smoothstep(m.t, 0, 1) : 0;
  }

  begin(kind, time, origin, dx, dz) {
    const steps = 1 + Math.round(Math.abs(dz) / stride);
    // Use whole physics ticks so the exact handover between feet is sampled.
    const duration = kind === 'sidestep' ? 28 / 60 : dx ? .58 : steps * (dz < 0 ? 16 : 21) / 60;
    this.move = { kind, start: time, t: 0, duration, steps, from: origin.clone(),
      to: origin.clone().add(new Vector3(dx, 0, dz)) };
    return this.move;
  }

  landed(time, origin) {
    this.home.copy(origin);
    this.ready = time + .55;
    this.dodgeReady = time + .4;
  }

  cancel() {
    this.move = this.danger = null;
  }
}

// The first step opens the stance, subsequent feet pass each other, and
// the last step closes it. One sole is stationary throughout each phase.
export function strides(move) {
  const { t, steps, from, to } = move;
  const phase = t * steps;
  const index = Math.min(steps - 1, Math.floor(phase));
  const u = phase - index;
  const swing = index % 2 ? 'R' : 'L';
  const step = (to.z - from.z) / (steps - 1);
  const planted = from.z + index * step;
  const start = from.z + Math.max(0, index - 1) * step;
  const end = from.z + Math.min(steps - 1, index + 1) * step;
  const moving = start + (end - start) * MathUtils.smoothstep(u, 0, 1);
  const center = index === 0 ? u * u / 2
    : index === steps - 1 ? steps - 1 - (1 - u) ** 2 / 2 : phase - .5;
  return { swing, planted, moving, z: from.z + center * step, lift: Math.sin(Math.PI * u) ** 2 };
}
