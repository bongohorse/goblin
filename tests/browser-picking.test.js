import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {createGoblinRig} from '../src/goblin-rig.js';
import {pickBody} from '../src/grab.js';
import {pickPoint} from './g2-browser.cjs';

test('browser targets stay on the visible collider as the reset pose settles', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({x: 0, y: -9.81, z: 0});
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(6, .2, 6).setTranslation(0, -.2, 0).setFriction(.9));
    const rig = createGoblinRig(RAPIER, world);
    const camera = new THREE.PerspectiveCamera(50, 1280 / 720, .05, 80);
    camera.position.set(0, 3.1, 6.4);
    const raycaster = new THREE.Raycaster();
    function hit({x, y}) {
      raycaster.setFromCamera({x: x / 640 - 1, y: 1 - y / 360}, camera);
      const {origin, direction} = raycaster.ray;
      const pick = pickBody(RAPIER, world, rig.byBody.keys(), origin, direction);
      return pick && rig.byBody.get(pick.body.handle).spec.id;
    }

    const poses = [];
    let sawOcclusion = false;
    for (let step = 0; step <= 24; step++) {
      if (step) world.step();
      const torso = rig.byId.get('torso').body.translation();
      camera.lookAt(torso.x, torso.y + .15, torso.z);
      camera.updateMatrixWorld();
      const parts = Array.from(rig.byId, ([id, {body}]) => {
        const p = new THREE.Vector3().copy(body.translation()).project(camera);
        return {id, screen: {x: (1 + p.x) * 640, y: (1 - p.y) * 360}};
      });
      poses.push(parts);
      sawOcclusion ||= hit(parts.find(p => p.id === 'pelvis').screen) === 'torso';
      for (const {id} of parts) {
        assert.equal(hit(pickPoint(parts, id)), id, `${id} at step ${step}`);
        // The game advances at most three fixed steps per rendered frame.
        if (step >= 3) {
          assert.equal(hit(pickPoint(poses[step - 3], id)), id, `${id} one frame later at step ${step}`);
        }
      }
    }
    assert.ok(sawOcclusion, 'fixture must reproduce the covered pelvis center');
  } finally {
    world.free();
  }
});
