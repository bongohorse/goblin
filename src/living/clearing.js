import * as T from 'three';
import { character } from './character.js';

function texture(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function forest(scene) {
  let seed = 127;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const map = texture(512, ctx => {
    ctx.fillStyle = '#406367';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = i % 2 ? '#0d303822' : '#aedb9620';
      ctx.beginPath();
      ctx.ellipse(random() * 512, random() * 512, random() * 6 + 1, 1 + random() * 2, random(), 0, 7);
      ctx.fill();
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(32, 32);
  const ground = new T.Mesh(new T.PlaneGeometry(128, 128), new T.MeshStandardMaterial({ map }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Distant scenery follows the shot. Only the textured ground is in play.
  const background = new T.Group();
  scene.add(background);
  const dummy = new T.Object3D();
  function batch(geometry, instances) {
    const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial({ flatShading: true }), instances.length);
    instances.forEach(([color, x, y, z, w, h, d, tilt = 0], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.z = tilt;
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    background.add(mesh);
  }
  const boulders = [], branches = [], trunks = [];
  for (let i = 0; i < 54; i++) {
    const x = random() * 30 - 15, z = -7 - random() * 14;
    const h = random() * 6 + 3;
    trunks.push([0x203445, x, 3, z, .29, 7, .29, .16 * random() - .08]);
    for (let j = 0; j < 3; j++) {
      const w = 2.4 - j * .4;
      branches.push([0x144946, x, h * (.34 + j * .2), z, w, h * .62, w]);
    }
  }
  for (let i = 0; i < 98; i++) {
    const x = random() * 22 - 11, z = -4 - random() * 3;
    const h = random() * .85 + .15;
    boulders.push([i % 3 ? 0x254655 : 0x295a51, x, .03, z, h * 1.6, h, h, random() * .7]);
    for (let j = 0; j < 4; j++) {
      branches.push([0x418069, x + random(), .16, z + .8, .13, random() * .65 + .22, .1, random() * 1.7 - .85]);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = (2.92 + random() * 1.8) * side, z = -2.3 - random(), h = .2 + random() * .35;
      trunks.push([0xe7be89, x, h / 2, z, h * .17, h, h * .17]);
      boulders.push([0xff712e, x, h, z, h * .58, h * .32, h * .58, random() * .4 - .2]);
    }
  }
  batch(new T.CylinderGeometry(.8, 1, 1, 7), trunks);
  batch(new T.ConeGeometry(1, 1, 7), branches);
  batch(new T.DodecahedronGeometry(1), boulders);
  const fireflies = new T.BufferGeometry();
  const dots = [];
  for (let i = 0; i < 90; i++) dots.push(random() * 17 - 8.5, random() * 6, -2 - random() * 5);
  fireflies.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  const lights = new T.Points(fireflies, new T.PointsMaterial({ size: .064, color: 0xffe799 }));
  background.add(lights);
  const glow = new T.PointLight(0xffdeaa, 26, 7);
  glow.position.set(-1.2, 3.8, 1.75);
  background.add(glow);
  return (focus, time) => {
    ground.position.set(Math.round(focus.x / 4) * 4, 0, Math.round(focus.z / 4) * 4);
    background.position.set(focus.x, 0, focus.z);
    lights.position.set(.13 * Math.cos(time), .14 * Math.sin(time * .8), 0);
  };
}

export function clearing(canvas, game) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  scene.background = new T.Color(0x356272);
  scene.fog = new T.Fog(0x366273, 7, 24);
  const camera = new T.PerspectiveCamera(36, 1, .1, 55);
  const focus = new T.Vector3(), target = new T.Vector3();
  scene.add(new T.HemisphereLight(0xe4f6ff, 0xffc6ac, 1.64));
  const rim = new T.DirectionalLight(0xb8ffef, 3.2);
  rim.position.set(1, 2, -2);
  scene.add(rim);
  const scenery = forest(scene);
  const sync = character(scene);
  // Soft contact shadows follow every segment without a shadow-map pass.
  const shadow = texture(64, ctx => {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#051628');
    gradient.addColorStop(1, '#05162800');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
  const plane = new T.PlaneGeometry(1, 1);
  const shadows = Array.from(game.rig.byId.values(), ({ body, spec }) => {
    const mesh = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return { mesh, body, radius: spec.shape.radius ?? .19 };
  });

  // Only reduce resolution after sustained slow rendering. A single stall,
  // paused tab or reset shouldn't change image quality. Retry on resize.
  let frames = 0, slow = 0;
  function sampleFrame(seconds) {
    const ratio = renderer.getPixelRatio();
    if (ratio <= .65 || seconds <= 0) return;
    if (seconds > .04) slow++;
    if (++frames < 30) return;
    if (slow >= 22) renderer.setPixelRatio(Math.max(.65, ratio * .75));
    frames = slow = 0;
  }

  function resize() {
    frames = slow = 0;
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();

  function draw(delta, snap = false) {
    sync(game);
    const pelvis = game.rig.byId.get('pelvis').body.translation();
    const head = game.rig.byId.get('head').body.translation();
    target.copy(pelvis).lerp(head, .34);
    target.y = Math.max(.96, target.y - .06);
    // Keep a stable viewpoint during footwork. Follow the ragdoll after
    // release, then frame the next bout around the new landing site.
    if (game.mode === 'standing') {
      const follow = 1 - T.MathUtils.smoothstep(camera.aspect, .45, .87);
      target.x = T.MathUtils.lerp(game.feet.home.x, pelvis.x, .62 * follow);
      target.z = game.feet.home.z;
      target.y = 1.33;
    }
    if (snap) focus.copy(target);
    else if (!game.grab.active && !game.touch) focus.lerp(target, 1 - Math.exp(-7 * delta));
    const distance = Math.max(7.62, 4.78 / camera.aspect);
    camera.position.copy(focus).add(new T.Vector3(0, distance * .185, distance));
    camera.lookAt(focus);
    scenery(focus, game.time);
    for (const { body, mesh, radius } of shadows) {
      const { x, y, z } = body.translation();
      mesh.position.set(x, .004, z);
      mesh.scale.setScalar(radius * 3.8 + y * .48);
      mesh.material.opacity = .76 / (1 + y * y * 4);
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    const resources = new Set();
    scene.traverse(object => {
      if (object.isInstancedMesh) resources.add(object);
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
      if (object.material?.map) resources.add(object.material.map);
    });
    for (const resource of resources) resource.dispose();
    renderer.dispose();
  }
  return { camera, resize, draw, sampleFrame, dispose, stats: renderer.info };
}
