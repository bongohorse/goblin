import * as T from 'three';
import { RIG_PARTS } from '../goblin-rig.js';

const skin = 0x92cf51, light = 0xb7e670, dark = 0x32552c, hair = 0x314030;
const scarf = 0xec4931, leather = 0x603328, gold = 0xffb735, cloth = 0x265063;

// Cosmetic children only. Each root follows one Rapier body, even while held.
export function character(scene) {
  const parts = {}, materials = new Map(), eyes = [];
  const sphere = new T.SphereGeometry(1, 24, 16);
  const cone = new T.ConeGeometry(1, 1, 16);
  const ring = new T.TorusGeometry(1, .2, 8, 24);
  function mesh(parent, geometry, color, x, y, z, w, h, d) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({
      color, roughness: color === gold ? .36 : .78, metalness: color === gold ? .4 : 0
    }));
    const object = new T.Mesh(geometry, materials.get(color));
    object.position.set(x, y, z);
    object.scale.set(w, h, d);
    parent.add(object);
    return object;
  }
  const oval = (parent, ...args) => mesh(parent, sphere, ...args);
  for (const { id, shape } of RIG_PARTS) {
    const group = parts[id] = new T.Group();
    scene.add(group);
    if (id.startsWith('foot')) {
      oval(group, leather, 0, .015, 0, .15, .143, .23);
      oval(group, 0x362333, 0, -.055, 0, .15, .05, .23);
    } else if (id.startsWith('hand')) {
      oval(group, skin, 0, 0, 0, .126, .14, .13);
      oval(group, light, id.endsWith('L') ? -.095 : .095, .04, .056, .054, .077, .06);
    } else if (shape.type === 'capsule') {
      const color = id.startsWith('lowerLeg') ? leather : id.includes('Arm') ? skin : cloth;
      const radius = shape.radius * (id === 'torso' ? 1.18 : 1.06);
      mesh(group, new T.CapsuleGeometry(radius, 2 * shape.half, 6, 16), color, 0, 0, 0, 1, 1, 1);
      if (id.startsWith('lower')) {
        const arm = id.includes('Arm');
        mesh(group, new T.CylinderGeometry(radius * 1.2, radius * 1.2, .095, 18),
          arm ? leather : 0x9c5b39, 0, arm ? -.085 : .085, 0, 1, 1, 1);
        oval(group, gold, 0, arm ? -.085 : .085, radius * 1.18, .028, .028, .016);
      }
    }
  }

  const { torso } = parts;
  // Rig v1 has an X-only neck and a ball collider. Turn the whole head
  // locally around that sphere, keeping its Rapier root untouched.
  const head = new T.Group();
  head.name = 'head-visual';
  parts.head.add(head);
  mesh(torso, new T.CylinderGeometry(.293, .282, .126, 28), leather, 0, -.16, 0, 1, 1, 1);
  mesh(torso, new T.BoxGeometry(.152, .124, .035), gold, 0, -.16, .288, 1, 1, 1);
  mesh(torso, new T.BoxGeometry(.08, .061, .04), leather, 0, -.16, .29, 1, 1, 1);
  oval(torso, scarf, 0, .245, 0, .358, .126, .32);
  oval(torso, 0xb32c28, 0, .188, .008, .323, .099, .31).rotation.z = .18;
  oval(torso, scarf, -.16, .11, .259, .075, .19, .05).rotation.z = -.55;
  oval(head, skin, 0, .01, 0, .52, .48, .47);
  oval(head, light, 0, -.204, .18, .391, .244, .304);

  for (const side of [-1, 1]) {
    const ear = new T.Group();
    ear.position.set(side * .575, .051, -.02);
    ear.rotation.z = -side * 1.12;
    head.add(ear);
    mesh(ear, cone, skin, 0, 0, 0, .234, .59, .15);
    mesh(ear, cone, 0xe48a65, 0, -.013, .063, .142, .46, .094);
    if (side === -1) mesh(head, ring, gold, -.554, -.104, .046, .078, .094, .078);
    const eye = new T.Group();
    head.add(eye);
    eye.position.set(side * .196, .052, .396);
    eye.rotation.y = side * .24;
    oval(eye, 0xfff1bc, 0, 0, 0, .161, .154, .109);
    const pupil = oval(eye, 0x271928, -side * .024, 0, .092, .079, .091, .043);
    oval(pupil, 0xffffff, -.31, .34, .86, .27, .23, .16);
    const brow = oval(head, hair, side * .204, .193, .403, .176, .042, .047);
    brow.rotation.y = side * .35;
    eyes.push({ eye, pupil, brow, side });
    for (let i = 0; i < 3; i++) {
      oval(head, dark, side * (.254 + i * .041), -.107 + i % 2 * .026, .405 - i * .029, .012, .012, .012);
    }
  }
  oval(head, 0x79b33f, 0, -.063, .494, .114, .089, .106);
  const mouth = oval(head, 0x40232a, 0, -.238, .47, .228, .065, .035);
  mouth.rotation.z = .075;
  for (const side of [-1, 1]) {
    mesh(head, cone, 0xfff4cd, side * .155, -.217, .485, .039, .124, .037).rotation.z = -side * .19;
  }
  for (let i = -1; i <= 1; i++) {
    const tuft = mesh(head, cone, hair, .12 * i, .47 - .036 * Math.abs(i), .02, .113, .32, .16);
    tuft.rotation.z = -.48 + i * .18;
    tuft.rotation.x = -.35;
  }

  return game => {
    for (const [id, { body }] of game.rig.byId) {
      parts[id].position.copy(body.translation());
      parts[id].quaternion.copy(body.rotation());
    }
    head.rotation.y = game.headYaw;
    const { anger, flinch } = game.balance;
    const rise = game.riseProgress;
    const push = T.MathUtils.smoothstep(rise, .15, .46) * (1 - T.MathUtils.smoothstep(rise, .64, .89));
    const effort = Math.max(push, Math.min(1, (game.reflexes?.held ?? 0) * 4));
    const falling = game.reflexes?.strength ?? 0;
    // The grab moves with the body. Project it into the head's own frame,
    // even when the goblin is hanging upside down.
    const grip = effort && game.grab.active ? head.worldToLocal(game.grab.anchor()).normalize() : null;
    const sideLook = game.recovery?.arm === 'L' ? .5 : -.5;
    const gazeX = T.MathUtils.lerp(game.lookX, grip?.x ?? sideLook, effort);
    const gazeY = T.MathUtils.lerp(game.lookY, grip?.y ?? -.8, effort);
    const blink = Math.min(1, Math.abs((game.time + .6) % 3.2 - 1.6) * 11);
    for (const { eye, pupil, brow, side } of eyes) {
      pupil.position.x = -.024 * side + (gazeX - game.headYaw) * .05;
      pupil.position.y = (gazeY - game.headPitch) * .047;
      eye.scale.y = Math.max(.074, blink * (1 - game.guard * .35 - flinch * .4 - anger * .2 - effort * .3));
      brow.rotation.z = side * (.22 - .65 * game.guard + .12 * game.taunt + .32 * (anger + effort) - .56 * falling);
      brow.position.y = .193 + .026 * (game.taunt * side + game.guard) + .048 * game.recoil - .032 * (anger + effort) + .04 * falling;
    }
    mouth.scale.y = game.mode === 'dynamic' ? .094 : .032 + .036 * game.taunt + .035 * flinch;
    mouth.scale.x = game.mode === 'dynamic' ? .107 : .203;
  };
}
