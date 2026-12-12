import { Quaternion, Vector3 } from 'three';
import { worldAnchor } from '../goblin-rig.js';

// Assisted balance reserve. A poke loads the stance once, regardless of
// pointer event frequency. The load dissipates while the goblin recovers.
export class Balance {
  constructor() {
    this.load = this.flinch = this.brace = this.temper = this.anger = 0;
    this.side = this.pull = this.lateral = 0;
    this.catchStep = false;
  }

  poke(game, hit) {
    const id = game.rig.byBody.get(hit.body.handle).spec.id;
    const vulnerable = id === 'head' || id.startsWith('foot');
    const leverage = vulnerable ? .44 : id.includes('Arm') || id.startsWith('hand') ? .32 : .38;
    this.load += leverage * (1 - .22 * game.guard);
    this.temper = Math.min(1, this.temper + .37);
    this.side = Math.sign(hit.point.x - game.rig.byId.get('pelvis').body.translation().x);
    this.catchStep = true;
    this.lateral = 0;
    game.feet.stopWalking();
  }

  step(dt, pressed) {
    this.load = Math.max(0, this.load - dt * .64);
    this.temper = Math.max(0, this.temper - dt * .075);
    const irritated = this.temper > .56;
    this.anger += ((irritated ? 1 : 0) - this.anger) * .1;
    const strain = Math.min(1, this.load * 1.65 + this.pull * .6);
    this.flinch += (strain - this.flinch) * .26;
    const cover = Math.max(pressed ? .7 : 0, this.anger * .74, this.flinch);
    this.brace += (cover - this.brace) * .18;
  }
}

// Store a material point on the moving part. When a deliberate pull beats
// the stance, the spring attaches there, not at the old world coordinate.
export class Touch {
  constructor({ body, point }, now, resistance) {
    this.body = body;
    this.origin = point.clone();
    this.local = point.clone().sub(body.translation())
      .applyQuaternion(new Quaternion().copy(body.rotation()).invert());
    this.start = now;
    this.step = null;
    this.resistance = resistance;
  }

  currentHit() {
    return { body: this.body, point: new Vector3().copy(worldAnchor(this.body, this.local)) };
  }
}
