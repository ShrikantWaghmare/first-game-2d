// All 3D drawing (three.js). Reads game state, never changes it.
import * as THREE from 'three';
import { R, TRACK, SPIKE_H, HORIZON } from './core.js';
import { obstacleX, START } from './crowd.js';

const RR = 4, K = RR / R;                       // ring radius in world units
const PI = Math.PI;

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 200);
  let w = 1, h = 1, clock = 0, shakeT = 0, punchT = 0;

  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const shiny = (color) => new THREE.MeshPhongMaterial({ color, shininess: 80, specular: 0x666666 });
  const basic = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (sx, sy, sz) => new THREE.BoxGeometry(sx, sy, sz);
  const cyl = (a, b, hh, n = 24) => new THREE.CylinderGeometry(a, b, hh, n);
  const sphere = new THREE.SphereGeometry(1, 24, 18);
  const lowSphere = new THREE.SphereGeometry(1, 12, 10);
  const disc = new THREE.CircleGeometry(1, 24).rotateX(-PI / 2);
  const shadowMat = basic(0x000000, { transparent: true, opacity: 0.22, depthWrite: false });
  const shadow = (parent, r) => { const m = mesh(disc, shadowMat, parent); m.scale.set(r, 1, r); return m; };
  const gemGeo = new THREE.OctahedronGeometry(0.3);
  const gemMat = new THREE.MeshPhongMaterial({ color: 0x3ff0ff, emissive: 0x11808f, shininess: 120, flatShading: true });
  const ballMat = shiny(0xffffff);

  function scene(fog) {
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x8a70b8, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(5, 10, 6);
    s.add(sun);
    if (fog) s.fog = new THREE.Fog(fog, 30, 75);
    return s;
  }
  function pool(parent, factory) {
    const items = [];
    let used = 0;
    return {
      begin() { used = 0; },
      get() { let m = items[used]; if (!m) { m = factory(); parent.add(m); items.push(m); } m.visible = true; used += 1; return m; },
      end() { for (let i = used; i < items.length; i++) items[i].visible = false; },
    };
  }
  const wrap = (v, len) => ((v % len) + len) % len;

  // ---------- particles ----------
  const PMAX = 260;
  const pMesh = new THREE.InstancedMesh(box(0.18, 0.18, 0.18), basic(0xffffff), PMAX);
  pMesh.frustumCulled = false;
  const parts = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < PMAX; i++) pMesh.setColorAt(i, tint.set(0xffffff));
  function burst(pos, color, n = 14, speed = 5) {
    for (let i = 0; i < n; i++) {
      if (parts.length >= PMAX) parts.shift();
      const a = Math.random() * PI * 2, v = speed * (0.4 + Math.random() * 0.8);
      parts.push({
        x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * v * 0.6, vy: 2 + Math.random() * v, vz: Math.sin(a) * v * 0.6,
        life: 0.9, color: Array.isArray(color) ? color[i % color.length] : color,
      });
    }
  }
  function drawParticles(dt) {
    for (const p of parts) {
      p.life -= dt; p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
    parts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.life * 9, p.life * 7, 0);
      dummy.scale.setScalar(Math.min(1, p.life * 2));
      dummy.updateMatrix();
      pMesh.setMatrixAt(i, dummy.matrix);
      pMesh.setColorAt(i, tint.set(p.color));
    });
    pMesh.count = parts.length;
    pMesh.instanceMatrix.needsUpdate = true;
    pMesh.instanceColor.needsUpdate = true;
  }

  // ---------- ring mode ----------
  const ring = scene();
  mesh(cyl(5.5, 3.6, 1.6, 40), [lambert(0xb44fd0), lambert(0xc99bf5), lambert(0x8d3aa8)], ring, 0, -1.1, 0);
  mesh(cyl(2.4, 2.4, 0.3, 40), lambert(0x9d6be8), ring, 0, -0.2, 0);
  mesh(new THREE.TorusGeometry(RR, 0.16, 12, 120).rotateX(PI / 2), lambert(0x6b4cff), ring, 0, -0.14, 0);
  const crown = mesh(new THREE.TorusKnotGeometry(0.8, 0.26, 96, 12), shiny(0xffc531), ring, 0, 1.15, 0);
  const floaters = [];
  const fColors = [0xffd23f, 0x3ff0ff, 0xff5c8a, 0x8cff66, 0xffffff];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2, rad = 7.5 + (i % 3) * 1.8;
    const geo = i % 3 === 0 ? box(0.8, 0.8, 0.8) : i % 3 === 1 ? lowSphere : new THREE.ConeGeometry(0.55, 1, 5);
    const m = mesh(geo, lambert(fColors[i % fColors.length]), ring, Math.cos(a) * rad, -2.5 + (i % 4) * 0.9, Math.sin(a) * rad);
    if (i % 3 === 1) m.scale.setScalar(0.45);
    floaters.push({ m, y: m.position.y, i });
  }
  const spikeGeo = new THREE.ConeGeometry(0.46, SPIKE_H * K * 1.6, 6);
  const spikeMat = new THREE.MeshPhongMaterial({ color: 0xff1f4f, emissive: 0x3a0010, flatShading: true });
  const spikes = pool(ring, () => new THREE.Mesh(spikeGeo, spikeMat));
  const ringGems = pool(ring, () => new THREE.Mesh(gemGeo, gemMat));
  const ringBall = mesh(sphere, ballMat, ring);
  ringBall.scale.setScalar(0.36);
  const ringShadow = shadow(ring, 0.36);
  const trail = Array.from({ length: 9 }, () => mesh(lowSphere, ballMat, ring));
  const history = [];
  const ringPos = (theta, pos, y) => new THREE.Vector3(Math.cos(theta) * (R + pos * TRACK) * K, y, Math.sin(theta) * (R + pos * TRACK) * K);

  function drawRing(g, screen) {
    const live = screen !== 'home';
    const theta = live ? g.theta : -PI / 2 + clock * 1.2;
    const pos = live ? g.pos : 1;
    const gone = screen === 'revive' || screen === 'over' || (screen === 'dying' && g.dead);
    const p = ringPos(theta, pos, 0.38);
    ringBall.position.copy(p);
    ringBall.visible = !gone && !(g.invuln > 0 && Math.floor(g.invuln * 10) % 2 === 0);
    ringShadow.position.set(p.x, 0.02, p.z);
    ringShadow.visible = !gone;
    if (screen === 'playing' || !live) history.unshift(p.clone());
    if (screen === 'ready') history.length = 0;
    history.length = Math.min(history.length, 19);
    trail.forEach((t, i) => {
      const q = history[(i + 1) * 2];
      t.visible = !!q && !gone;
      if (q) { t.position.copy(q); t.scale.setScalar(0.28 * (1 - i / 10)); }
    });
    spikes.begin(); ringGems.begin();
    if (live) {
      for (const s of g.spikes) {
        const ahead = s.a - g.theta;
        const grow = Math.max(0.01, Math.min(1, (HORIZON - ahead) / 0.4)) * (s.passed ? Math.max(0.01, 1 + ahead / 0.7) : 1);
        const m = spikes.get();
        const q = ringPos(s.a, s.side, (SPIKE_H * K * 1.6 * grow) / 2);
        m.position.copy(q);
        m.scale.set(1, grow, 1);
      }
      for (const gem of g.gemList) {
        const m = ringGems.get();
        m.position.copy(ringPos(gem.a, gem.side, 0.45 + Math.sin(clock * 4 + gem.a * 3) * 0.08));
        m.rotation.y = clock * 3;
      }
    }
    spikes.end(); ringGems.end();
    crown.rotation.set(clock * 0.5, clock * 0.9, 0);
    for (const f of floaters) { f.m.position.y = f.y + Math.sin(clock + f.i) * 0.35; f.m.rotation.x = clock * 0.4 + f.i; f.m.rotation.y = clock * 0.6; }
    return p;
  }

  // ---------- roads (rush and crowd) ----------
  function road(s, { surface, edge, ground, trees }) {
    mesh(box(6.8, 0.4, 130), lambert(surface), s, 0, -0.2, -50);
    mesh(box(0.3, 0.55, 130), lambert(edge), s, -3.55, -0.1, -50);
    mesh(box(0.3, 0.55, 130), lambert(edge), s, 3.55, -0.1, -50);
    mesh(box(90, 0.2, 140), lambert(ground), s, 0, -1.4, -50);
    const dashGeo = box(0.12, 0.02, 1.4), dashMat = basic(0xffffff, { transparent: true, opacity: 0.6 });
    const dashes = Array.from({ length: 36 }, (_, i) => mesh(dashGeo, dashMat, s, i % 2 ? 1 : -1, 0.015, 0));
    const trunk = cyl(0.18, 0.24, 1.4, 8), crownGeo = new THREE.ConeGeometry(1, 2, 7);
    const trunkMat = lambert(0x8a5a44);
    const props = Array.from({ length: 24 }, (_, i) => {
      const g = new THREE.Group();
      mesh(trunk, trunkMat, g, 0, -0.6, 0);
      const top = mesh(i % 3 ? crownGeo : lowSphere, lambert(trees[i % trees.length]), g, 0, 0.9, 0);
      if (i % 3 === 0) top.scale.setScalar(0.95);
      g.position.x = (i % 2 ? 1 : -1) * (5.2 + (i % 4) * 0.55);
      s.add(g);
      return g;
    });
    return (dist) => {
      dashes.forEach((d, i) => { d.position.z = 10 - wrap(Math.floor(i / 2) * 4.5 - dist, 81); });
      props.forEach((p, i) => { p.position.z = 12 - wrap(Math.floor(i / 2) * 7.5 + (i % 2) * 3 - dist, 90); });
    };
  }

  const rush = scene(0xbdeeff);
  const rushRoad = road(rush, { surface: 0x5a5fa8, edge: 0xffffff, ground: 0x5fd477, trees: [0x2fbf71, 0xffa630, 0xff6f91] });
  const obGeo = box(1.6, 1.25, 0.9), capGeo = box(1.72, 0.22, 1.02);
  const obMats = [shiny(0xff4f5e), shiny(0xffa21f), shiny(0x9b5de5)];
  const capMat = lambert(0xffffff);
  const blocks = pool(rush, () => {
    const g = new THREE.Group();
    g.userData.body = mesh(obGeo, obMats[0], g, 0, 0.63, 0);
    mesh(capGeo, capMat, g, 0, 1.34, 0);
    shadow(g, 1.05).position.y = 0.02;
    return g;
  });
  const roadGems = pool(rush, () => new THREE.Mesh(gemGeo, gemMat));
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.42);
  heartShape.bezierCurveTo(-0.75, 0.05, -0.38, 0.62, 0, 0.22);
  heartShape.bezierCurveTo(0.38, 0.62, 0.75, 0.05, 0, -0.42);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05 });
  const heartMat = shiny(0xff2f6d);
  const hearts = pool(rush, () => new THREE.Mesh(heartGeo, heartMat));
  const runner = new THREE.Group();
  rush.add(runner);
  const runnerBall = mesh(sphere, ballMat, runner);
  runnerBall.scale.setScalar(0.55);
  const stripe = mesh(new THREE.TorusGeometry(0.55, 0.07, 8, 32), lambert(0x2d2a6e), runner);
  stripe.rotation.y = PI / 2;
  const runnerShadow = shadow(rush, 0.6);

  function drawRush(g, screen) {
    const live = screen !== 'home';
    const dist = live ? g.dist : clock * 7;
    const x = live ? g.x * 2 : Math.sin(clock * 0.9) * 1.6;
    const gone = screen === 'revive' || screen === 'over' || (screen === 'dying' && g.dead);
    rushRoad(dist);
    runner.position.set(x, 0.57, 0);
    runner.rotation.z = live ? (x - g.lane * 2) * 0.25 : 0;
    stripe.rotation.set(-dist / 0.55, PI / 2, 0, 'YXZ');
    runner.visible = !gone && !(live && g.invuln > 0 && Math.floor(g.invuln * 10) % 2 === 0);
    runnerShadow.position.set(x, 0.02, 0);
    runnerShadow.visible = !gone;
    blocks.begin(); roadGems.begin(); hearts.begin();
    if (live) {
      for (const r of g.rows) {
        for (const lane of r.blocked) {
          const m = blocks.get();
          m.position.set(lane * 2, 0, -(r.z - g.dist));
          m.userData.body.material = obMats[r.type];
          m.scale.y = r.hit ? 0.3 : 1;
        }
      }
      for (const it of g.items) {
        const m = it.kind === 'gem' ? roadGems.get() : hearts.get();
        m.position.set(it.lane * 2, 0.65 + Math.sin(clock * 4 + it.z) * 0.1, -(it.z - g.dist));
        m.rotation.y = clock * 3;
      }
    }
    blocks.end(); roadGems.end(); hearts.end();
    return runner.position;
  }

  // ---------- crowd ----------
  const crowd = scene(0xffdcae);
  const crowdRoad = road(crowd, { surface: 0x8f86c9, edge: 0x7b5cff, ground: 0x45c4f5, trees: [0xff5c8a, 0xffc531, 0x3ecf8e] });
  const MEN = 110;
  const men = new THREE.InstancedMesh(lowSphere, ballMat, MEN);
  const heads = new THREE.InstancedMesh(lowSphere, ballMat, MEN);
  men.frustumCulled = heads.frustumCulled = false;
  crowd.add(men, heads);

  function label(text, fill, stroke, wpx = 256, hpx = 160, size = 96) {
    const c = document.createElement('canvas');
    c.width = wpx; c.height = hpx;
    const x = c.getContext('2d');
    x.font = `900 ${size}px system-ui, Roboto, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 14; x.strokeStyle = stroke; x.lineJoin = 'round';
    x.strokeText(text, wpx / 2, hpx / 2);
    x.fillStyle = fill; x.fillText(text, wpx / 2, hpx / 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const panel = box(3.1, 1.9, 0.14), post = cyl(0.11, 0.11, 2.5, 8), face = new THREE.PlaneGeometry(2.8, 1.75);
  const goodMat = lambert(0x1fa8ff, { transparent: true, opacity: 0.72 });
  const badMat = lambert(0xff3d5a, { transparent: true, opacity: 0.72 });
  const postMat = lambert(0xffffff);
  const spikeRoll = new THREE.ConeGeometry(0.2, 0.55, 8);
  const rollMat = shiny(0xff3d5a), rollTip = lambert(0xffffff);
  const rollGeo = cyl(0.32, 0.32, 1.6, 16).rotateZ(PI / 2);
  let level = null, built = [], disposables = [];

  function buildLevel(g) {
    built.forEach((o) => crowd.remove(o.node));
    disposables.forEach((d) => d.dispose());
    built = []; disposables = [];
    level = g;
    const textMat = (tex) => { const m = basic(0xffffff, { map: tex, transparent: true, depthWrite: false }); disposables.push(m, tex); return m; };
    for (const gate of g.gates) {
      const node = new THREE.Group();
      for (const [side, x] of [[gate.left, -1.65], [gate.right, 1.65]]) {
        const good = side.op === '+' || side.op === 'x';
        mesh(panel, good ? goodMat : badMat, node, x, 1.35, 0);
        const sign = { '+': '+', '-': '\u2212', x: '\u00d7', '/': '\u00f7' }[side.op];
        mesh(face, textMat(label(sign + side.val, '#ffffff', good ? '#0b5fa8' : '#9c1029')), node, x, 1.35, 0.09);
      }
      for (const x of [-3.25, 0, 3.25]) mesh(post, postMat, node, x, 1.2, 0);
      crowd.add(node);
      built.push({ node, z: gate.z, gate });
    }
    for (const o of g.obstacles) {
      const node = new THREE.Group();
      const roller = new THREE.Group();
      node.add(roller);
      mesh(rollGeo, rollMat, roller);
      for (let i = 0; i < 12; i++) {
        const a = (i / 6) * PI, c = mesh(spikeRoll, rollTip, roller, (i < 6 ? -0.4 : 0.4) * (o.w / 2) * 1.2, Math.cos(a) * 0.45, Math.sin(a) * 0.45);
        c.rotation.x = a;
      }
      roller.position.y = 0.55;
      shadow(node, 0.9).position.y = 0.02;
      crowd.add(node);
      built.push({ node, z: o.z, ob: o, roller });
    }
  }

  const boss = new THREE.Group();
  crowd.add(boss);
  const bossMat = shiny(0x7a1fa2);
  mesh(sphere, bossMat, boss, 0, 1.6, 0).scale.setScalar(1.6);
  for (const x of [-0.55, 0.55]) {
    mesh(sphere, basic(0xffffff), boss, x, 2.05, 1.35).scale.setScalar(0.34);
    mesh(sphere, basic(0x220022), boss, x, 2.0, 1.65).scale.setScalar(0.16);
    const horn = mesh(new THREE.ConeGeometry(0.34, 1.1, 8), lambert(0xffc531), boss, x * 1.7, 3.1, 0);
    horn.rotation.z = -x * 0.9;
    mesh(box(0.6, 0.14, 0.14), basic(0x220022), boss, x, 2.5, 1.45).rotation.z = x * 0.6;
  }
  shadow(boss, 1.8).position.y = 0.02;
  const hpMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  const hpSprite = new THREE.Sprite(hpMat);
  hpSprite.scale.set(2.6, 1.3, 1);
  hpSprite.position.y = 4.4;
  boss.add(hpSprite);
  let hpShown = -1, hpAt = 0;

  const gems3 = pool(crowd, () => new THREE.Mesh(gemGeo, gemMat));
  const crowdCenter = new THREE.Vector3();

  function drawCrowd(g, screen) {
    const live = screen !== 'home';
    if (g !== level) buildLevel(g);
    const dist = live ? g.z : clock * 6;
    const x = live ? g.x : Math.sin(clock * 0.8) * 1.2;
    crowdRoad(dist);
    const gone = screen === 'revive' || screen === 'over';
    const n = gone && g.dead ? 0 : Math.min(MEN, live ? g.count : START * 3);
    const fight = g.fighting ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const r = 0.25 * Math.sqrt(i), a = i * 2.39996;
      const px = Math.max(-3.2, Math.min(3.2, x + Math.cos(a) * r));
      const pz = Math.sin(a) * r * 0.9 - fight * 1.3;
      const bob = Math.abs(Math.sin(clock * 9 + i * 1.7)) * 0.14;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(px, 0.24 + bob, pz);
      dummy.scale.set(0.17, 0.24, 0.17);
      dummy.updateMatrix();
      men.setMatrixAt(i, dummy.matrix);
      dummy.position.set(px, 0.57 + bob, pz);
      dummy.scale.setScalar(0.14);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);
    }
    men.count = heads.count = n;
    men.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    for (const b of built) {
      const z = -(b.z - (live ? g.z : 0));
      b.node.position.z = z;
      b.node.visible = live && z < 3 && z > -70 && !(b.gate && b.gate.done);
      if (b.ob) { b.node.position.x = obstacleX(b.ob, g.t); b.roller.rotation.x = clock * 6; }
    }
    gems3.begin();
    if (live) {
      for (const it of g.items) {
        const m = gems3.get();
        m.position.set(it.x, 0.6, -(it.z - g.z));
        m.rotation.y = clock * 3;
      }
    }
    gems3.end();
    boss.visible = live && g.boss.hp > 0 && g.boss.z - g.z < 70;
    boss.position.z = -(g.boss.z - g.z) - 0.8;
    boss.scale.setScalar(0.65 + 0.35 * (g.boss.hp / g.boss.start) + (g.fighting ? Math.sin(clock * 25) * 0.04 : 0));
    if (g.boss.hp !== hpShown && boss.visible && (!g.fighting || clock - hpAt > 0.1)) {
      hpShown = g.boss.hp;
      hpAt = clock;
      hpMat.map?.dispose();
      hpMat.map = label(String(hpShown), '#ffffff', '#3b0752', 256, 128, 92);
      hpMat.needsUpdate = true;
    }
    return crowdCenter.set(x, 0.5, 0);
  }

  // ---------- camera and frame ----------
  const scenes = { loop: ring, rush, crowd };
  let player = new THREE.Vector3();
  const look = new THREE.Vector3(), offset = new THREE.Vector3();

  function placeCamera(mode, screen) {
    const tanV = Math.tan((camera.fov * PI) / 360), tanH = tanV * camera.aspect;
    if (mode === 'loop') {
      const d = Math.max(5.6 / tanH, 6.2 / tanV);
      look.set(0, 0, 0.2);
      offset.set(0, Math.sin(0.9) * d, Math.cos(0.9) * d);
    } else {
      look.set(0, 0.6, -6);
      offset.set(0, 5.2, 13.2);
      offset.multiplyScalar(Math.max(1, (3.6 / tanH + 5.47) / 14.2));
    }
    camera.position.copy(look).add(offset);
    if (shakeT > 0) {
      camera.position.x += (Math.random() - 0.5) * shakeT * 1.6;
      camera.position.y += (Math.random() - 0.5) * shakeT * 1.6;
    }
    camera.lookAt(look);
    if (screen === 'home') camera.setViewOffset(w, h, 0, h * (mode === 'loop' ? 0.07 : 0.13), w, h);
    else camera.clearViewOffset();
  }

  function resize(width, height) {
    w = width; h = height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render({ mode, screen, game, dt, color }) {
    clock += dt;
    shakeT = Math.max(0, shakeT - dt);
    punchT = Math.max(0, punchT - dt);
    ballMat.color.set(color);
    const s = scenes[mode];
    if (pMesh.parent !== s) { s.add(pMesh); parts.length = 0; }
    player = (mode === 'loop' ? drawRing : mode === 'rush' ? drawRush : drawCrowd)(game, screen);
    drawParticles(dt);
    camera.fov = 52 - Math.sin((punchT / 0.25) * PI) * 2.5;
    camera.updateProjectionMatrix();
    placeCamera(mode, screen);
    renderer.render(s, camera);
  }

  const projected = new THREE.Vector3();
  return {
    resize, render,
    shake: () => { shakeT = 0.35; },
    punch: () => { punchT = 0.25; },
    burst: (color, n, speed) => burst(player, color, n, speed),
    confetti: () => burst(new THREE.Vector3(player.x, player.y + 1.5, player.z), [0xffd23f, 0x3ff0ff, 0xff5c8a, 0x8cff66], 140, 9),
    clear: () => { parts.length = 0; history.length = 0; shakeT = 0; },
    // screen position of a point above the player
    project(height = 1.6) {
      projected.copy(player); projected.y += height; projected.project(camera);
      return { x: (projected.x * 0.5 + 0.5) * w, y: (-projected.y * 0.5 + 0.5) * h };
    },
  };
}
