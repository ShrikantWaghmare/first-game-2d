// All 3D drawing (three.js). Reads game state, never changes it.
import * as THREE from 'three';
import { obstacleX, START } from './crowd.js';
import { padX } from './hop.js';
import { toon, flat, ink, model, place, block, ball } from './gfx/kit.js';
import { makeHero, animateHero, crowdModel } from './gfx/characters.js';
import * as P from './gfx/props.js';

const PI = Math.PI;
const MEN = 60;                                  // followers actually drawn
const PAD_Z = -0.3;
const wrap = (v, len) => ((v % len) + len) % len;
const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const range = (n) => Array.from({ length: n }, (_, i) => i);
const FOV = { menu: 34, hop: 40, rush: 50, crowd: 50 };

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 220);
  let w = 1, h = 1, clock = 0, shakeT = 0, punchT = 0;
  let low = false, fpsT = 0, fpsN = 0, lastScene = null;
  const suns = [];
  const player = new THREE.Vector3();

  const cache = new Map();
  const get = (key, make) => { let m = cache.get(key); if (!m) cache.set(key, (m = make())); return m; };

  const cloudMat = toon(0xffffff, { vertexColors: true, emissive: 0x8094cc, emissiveIntensity: 0.5 });
  const gemMat = toon(0xffffff, { vertexColors: true, emissive: 0x0d5f6c });
  const crowdMat = toon(0xffffff, { vertexColors: true });
  const bossMat = toon(0xffffff, { vertexColors: true });
  const flashMat = toon(0xffffff, { vertexColors: true, emissive: 0x99667a });
  const blobMat = flat(0x1d0c3d, { transparent: true, opacity: 0.25, depthWrite: false });
  const disc = new THREE.CircleGeometry(1, 20).rotateX(-PI / 2);

  function makeScene({ fog, shadow = 10 } = {}) {
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x9a78cc, 1.6));
    const sun = new THREE.DirectionalLight(0xfff2da, 1.75);
    sun.castShadow = !low;
    sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera;
    c.left = c.bottom = -shadow; c.right = c.top = shadow; c.near = 1; c.far = 70;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    s.add(sun, sun.target);
    suns.push(sun);
    s.userData.aim = (x, y, z) => { sun.position.set(x + 5, y + 12, z + 9); sun.target.position.set(x, y, z); };
    s.userData.aim(0, 0, 0);
    if (fog) s.fog = new THREE.Fog(fog, 34, 95);
    return s;
  }

  // reuse meshes from frame to frame
  function pools(scene) {
    const map = new Map();
    return {
      begin() { for (const p of map.values()) p.used = 0; },
      get(key, make) {
        let p = map.get(key);
        if (!p) map.set(key, (p = { items: [], used: 0 }));
        let node = p.items[p.used];
        if (!node) { node = make(); scene.add(node); p.items.push(node); }
        p.used += 1;
        node.visible = true;
        return node;
      },
      end() { for (const p of map.values()) for (let i = p.used; i < p.items.length; i++) p.items[i].visible = false; },
    };
  }
  const pooled = (pool, key, make, opts) => pool.get(key, () => place(get(key, make), null, opts));
  const put = (scene, key, make, opts) => place(get(key, make), scene, opts);
  const blob = (parent, r) => { const m = new THREE.Mesh(disc, blobMat); m.scale.set(r, 1, r); parent.add(m); return m; };

  const heroes = [];
  function hero(scene, i) {
    const h2 = heroes[i] || (heroes[i] = makeHero(i));
    const old = scene.userData.hero;
    if (old && old !== h2 && old.root.parent === scene) scene.remove(old.root);
    if (h2.root.parent !== scene) scene.add(h2.root);
    scene.userData.hero = h2;
    return h2;
  }

  // ---------- particles ----------
  const PMAX = 240;
  const pMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14), flat(0xffffff), PMAX);
  pMesh.frustumCulled = false;
  const parts = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < PMAX; i++) pMesh.setColorAt(i, tint.set(0xffffff));
  pMesh.count = 0;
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

  // ---------- home and character shop ----------
  const menu = makeScene({ shadow: 5 });
  put(menu, 'stage', P.stage, { receive: true });
  const menuClouds = range(8).map((i) => put(menu, 'cloud', P.cloud, { mat: cloudMat, cast: false }));
  const menuIsles = range(4).map((i) => put(menu, `island${i % 2}`, () => P.island(i % 2 ? '#ff8fc2' : '#3fc45a'), { cast: false }));
  const menuBalloons = [
    put(menu, 'balloonA', () => P.balloon('#ff5c8a', '#ffd23f'), { cast: false }),
    put(menu, 'balloonB', () => P.balloon('#4cc9f0', '#ffffff'), { cast: false }),
  ];
  const decor = { hop: new THREE.Group(), rush: new THREE.Group(), crowd: new THREE.Group() };
  menu.add(decor.hop, decor.rush, decor.crowd);
  for (const [x, z, s] of [[-1.65, 0.75, 0.55], [1.7, 0.35, 0.42]]) {
    const m = put(decor.hop, 'pad-spring-menu', () => P.pad('spring', 1.7));
    m.position.set(x, 1.05 * s, z); m.scale.setScalar(s);
  }
  const menuGem = put(decor.hop, 'gem', P.gem, { mat: gemMat });
  const menuCar = put(decor.rush, 'car0', () => P.car('#ff4f5e'));
  menuCar.position.set(1.68, 0, 0.3); menuCar.scale.setScalar(0.6); menuCar.rotation.y = -0.55;
  const menuBarrier = put(decor.rush, 'barrier', P.barrier);
  menuBarrier.position.set(-1.7, 0, 0.55); menuBarrier.scale.setScalar(0.55); menuBarrier.rotation.y = 0.4;
  const menuFans = [];

  function drawMenu(mode, skin) {
    const me = hero(menu, skin);
    const cycle = clock % 5;
    const jump = cycle > 3.6 && cycle < 4.3 ? Math.sin(((cycle - 3.6) / 0.7) * PI) : 0;
    me.root.visible = true;
    me.root.position.set(0, jump * 0.8 + 0.05, 0.45);
    me.root.scale.setScalar(1.5);
    me.root.rotation.set(0, Math.sin(clock * 0.7) * 0.3 + (jump ? ((cycle - 3.6) / 0.7) * PI * 2 : 0), 0);
    const land = cycle >= 4.3 && cycle < 4.5 ? Math.sin(((cycle - 4.3) / 0.2) * PI) * 0.2 : 0;
    animateHero(me, clock, { air: jump, wave: cycle > 0.8 && cycle < 2.4 ? 1 : 0, squash: 1 + Math.sin(clock * 3) * 0.025 - land });
    for (const key of Object.keys(decor)) decor[key].visible = key === mode;
    if (mode === 'crowd' && menuFans.skin !== skin) {
      menuFans.forEach((f) => decor.crowd.remove(f));
      menuFans.length = 0;
      menuFans.skin = skin;
      for (const [x, z] of [[-1.55, 0.5], [1.55, 0.6], [-0.95, -0.75], [1.0, -0.8], [-1.9, -0.45]]) {
        const fan = put(decor.crowd, `crowd${skin}`, () => crowdModel(skin), { at: [x, 0, z] });
        fan.scale.setScalar(0.65);
        menuFans.push(fan);
      }
    }
    menuFans.forEach((f, i) => { f.position.y = Math.abs(Math.sin(clock * 5 + i * 1.9)) * 0.18; f.rotation.y = -f.position.x * 0.2; });
    menuGem.position.set(-1.55, 1.6 + Math.sin(clock * 2) * 0.12, 0.7);
    menuGem.rotation.y = clock * 2;
    menuClouds.forEach((c, i) => {
      c.position.set(wrap(i * 4.7 + clock * (0.2 + (i % 3) * 0.1), 22) - 11, -3.6 + i * 1.35, -8 - (i % 3) * 3);
      c.scale.setScalar(0.55 + (i % 3) * 0.2);
    });
    menuIsles.forEach((s, i) => {
      s.position.set((i % 2 ? 1 : -1) * (3.9 + (i % 3) * 0.5), [4.6, 1.8, -3.2, -5][i] + Math.sin(clock * 0.8 + i) * 0.2, -13 - i);
      s.scale.setScalar(0.55);
    });
    menuBalloons[0].position.set(-2.9, 3.9 + Math.sin(clock * 0.9) * 0.25, -7);
    menuBalloons[1].position.set(3.1, 5.4 + Math.sin(clock * 0.7 + 2) * 0.25, -10);
    menuBalloons.forEach((b) => b.scale.setScalar(0.7));
    menu.userData.aim(0, 0, 0);
    player.copy(me.root.position);
  }

  // ---------- sky hop ----------
  const sky = makeScene({ shadow: 9 });
  const skyPool = pools(sky);
  const farIsles = range(8).map((i) => put(sky, `island${i % 2}`, () => P.island(i % 2 ? '#ff8fc2' : '#3fc45a'), { cast: false }));
  const farClouds = range(14).map(() => put(sky, 'cloud', P.cloud, { mat: cloudMat, cast: false }));
  const meadow = put(sky, 'island0', () => P.island('#3fc45a'), { cast: false, receive: true });
  meadow.position.set(0, -3.9, -1.6);
  meadow.scale.set(2.3, 1.6, 1.6);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(range(140).flatMap((i) => [hash(i) * 40 - 20, hash(i + 500) * 46 - 23, -28]), 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starGeo, starMat);
  sky.add(stars);
  const best = new THREE.Group();
  sky.add(best);
  const dashGeo = new THREE.BoxGeometry(0.34, 0.07, 0.05), dashMat = flat(0xffffff, { transparent: true, opacity: 0.85 });
  for (let i = 0; i < 11; i++) { const d = new THREE.Mesh(dashGeo, dashMat); d.position.set(-3.3 + i * 0.66, 0, -0.8); best.add(d); }
  put(best, 'flag-best', () => P.flag('#ff3f74')).position.set(3.25, 0, -0.8);
  let hopGame = null, lastVy = 0, bounceAt = -9, spinAt = -9;

  function drawHop(g, screen, skin, record) {
    if (g !== hopGame) { hopGame = g; lastVy = g.vy; bounceAt = spinAt = -9; }
    const yc = g.cam + 1;
    skyPool.begin();
    for (const p of g.pads) {
      const pw = Math.round(p.w * 10) / 10;
      const x = padX(p, g.t);
      const since = g.t - p.used;
      const dip = since < 0.26 ? Math.sin((since / 0.26) * PI) : 0;
      if (p.type === 'crumble') {
        const fall = p.broken ? g.t - p.broken : 0;
        for (const side of [-1, 1]) {
          const n = pooled(skyPool, `crumble${side}_${pw}`, () => P.crumbleHalf(pw, side), { receive: true });
          n.position.set(x + side * fall * 0.9, p.y - fall * fall * 9, PAD_Z);
          n.rotation.z = -side * fall * 2.4;
        }
      } else if (p.type === 'cloud') {
        const n = pooled(skyPool, 'cloud', P.cloud, { mat: cloudMat, cast: false });
        n.position.set(x, p.y - 0.5, PAD_Z);
        n.scale.setScalar(0.85 * clamp(2.2 - (g.t - p.broken), 0, 1));
      } else {
        const n = pooled(skyPool, `pad-${p.type}_${pw}`, () => P.pad(p.type, pw), { receive: true });
        const spring = p.type === 'spring';
        n.position.set(x, p.y - dip * (spring ? 0.06 : 0.17), PAD_Z);
        n.scale.set(spring ? 1 + dip * 0.18 : 1, spring ? 1 - dip * 0.35 : 1, spring ? 1 + dip * 0.18 : 1);
      }
    }
    for (const s of g.stars) {
      const n = pooled(skyPool, 'gem', P.gem, { mat: gemMat, cast: false });
      n.position.set(s.x, s.y + Math.sin(clock * 3 + s.y) * 0.1, 0.25);
      n.rotation.y = clock * 3 + s.y;
    }
    skyPool.end();
    best.visible = record > 5 && Math.abs(record * 2 - yc) < 16;
    best.position.y = record * 2;

    const me = hero(sky, skin);
    const gone = screen === 'revive' || screen === 'over' || (screen === 'dying' && g.dead);
    const playing = screen === 'playing' || screen === 'dying';
    if (g.vy - lastVy > 6) {
      bounceAt = clock;
      if (g.vy > 18) spinAt = clock;
      burst(player.set(g.x, g.y + 0.1, 0.3), '#ffffff', 5, 2);
    }
    lastVy = g.vy;
    const since = clock - bounceAt;
    const squash = since < 0.2 ? 1 - Math.sin((since / 0.2) * PI) * 0.3 : playing ? 1 + clamp(g.vy * 0.009, 0, 0.14) : 1;
    const spin = clock - spinAt < 0.65 ? ((clock - spinAt) / 0.65) * PI * 2 : 0;
    me.root.position.set(g.x, g.y, 0.45);
    me.root.scale.setScalar(0.9);
    me.root.rotation.set(0, clamp((g.tx - g.x) * 0.5, -0.7, 0.7) + spin, clamp((g.x - g.tx) * 0.25, -0.2, 0.2));
    me.root.visible = !gone && !(g.invuln > 0 && Math.floor(g.invuln * 10) % 2 === 0);
    animateHero(me, clock, { air: playing && since > 0.2 ? clamp(Math.abs(g.vy) / 14, 0, 1) : 0, squash });

    farIsles.forEach((s, i) => {
      s.position.set((i % 2 ? 1 : -1) * (5 + hash(i) * 5), yc + wrap(i * 6.3 - yc * 0.35, 48) - 24, -13 - (i % 4) * 3);
      s.scale.setScalar(0.5 + (i % 3) * 0.16);
    });
    farClouds.forEach((c, i) => {
      c.position.set(wrap(hash(i + 9) * 30 + clock * (0.15 + (i % 3) * 0.12), 30) - 15, yc + wrap(i * 3.4 - yc * 0.5, 46) - 23, -6 - (i % 4) * 4);
      c.scale.setScalar(0.5 + hash(i + 40) * 0.7);
    });
    meadow.visible = yc < 16;
    stars.position.y = yc;
    starMat.opacity = clamp((g.score - 115) / 40, 0, 1);
    sky.userData.aim(0, yc, 0);
    player.copy(me.root.position);
  }

  // ---------- shared by the two road modes ----------
  function sea(scene, color, y) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-PI / 2), toon(color));
    m.position.set(0, y, -60);
    scene.add(m);
    const waveGeo = new THREE.BoxGeometry(1.5, 0.03, 0.14), waveMat = flat(0xffffff, { transparent: true, opacity: 0.6 });
    const waves = range(30).map((i) => {
      const wave = new THREE.Mesh(waveGeo, waveMat);
      wave.position.set((i % 2 ? 1 : -1) * (4.8 + hash(i) * 12), y + 0.04, 0);
      scene.add(wave);
      return wave;
    });
    return (dist) => waves.forEach((wave, i) => {
      wave.position.z = 14 - wrap(i * 3.9 - dist, 117);
      wave.scale.x = 0.5 + 0.5 * Math.abs(Math.sin(clock * 1.5 + i));
    });
  }
  function sides(scene, kinds, level) {
    const list = range(18).map((i) => {
      const kind = kinds[i % kinds.length];
      const m = put(scene, `islet-${kind}`, () => P.islet(kind), { cast: false });
      m.position.set((i % 2 ? 1 : -1) * (6.6 + hash(i) * 3.4), level, 0);
      m.scale.setScalar(0.8 + hash(i + 70) * 0.35);
      return m;
    });
    return (dist) => list.forEach((m, i) => { m.position.z = 14 - wrap(i * 6.6 - dist, 118.8); });
  }

  // ---------- rush ----------
  const rush = makeScene({ fog: 0xbfeeff, shadow: 13 });
  const rushSea = sea(rush, 0x35c3e8, -1.7);
  const rushSides = sides(rush, ['palm', 'house', 'tree', 'palm', 'hut'], -1.2);
  const roadBed = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.7, 140), toon(0x62619a));
  roadBed.position.set(0, -0.35, -55);
  roadBed.receiveShadow = true;
  rush.add(roadBed);
  const curbs = put(rush, 'curbs', () => model(range(64).flatMap((i) => [-1, 1].map((k) => block(0.42, 0.34, 1.96, 0.08, i % 2 ? '#ffffff' : '#ff4f5e', { at: [k * 3.55, 0.04, -i * 2] }, 1))), 0.04), { cast: false, receive: true });
  const lanes = put(rush, 'lanes', () => model(range(30).flatMap((i) => [-1, 1].map((k) => block(0.14, 0.03, 1.7, 0.012, '#d9d8ff', { at: [k, 0.005, -i * 4.5] }, 1))), 0), { cast: false, receive: true });
  const arches = range(2).map(() => put(rush, 'arch', P.arch, { cast: false }));
  const rushBalloons = [
    put(rush, 'balloonA', () => P.balloon('#ff5c8a', '#ffd23f'), { cast: false }),
    put(rush, 'balloonB', () => P.balloon('#4cc9f0', '#ffffff'), { cast: false }),
    put(rush, 'balloonC', () => P.balloon('#8b6cff', '#ffd23f'), { cast: false }),
  ];
  const rushClouds = range(8).map((i) => {
    const c = put(rush, 'cloud', P.cloud, { mat: cloudMat, cast: false });
    c.position.set((i % 2 ? 1 : -1) * (7 + hash(i) * 14), 3 + hash(i + 3) * 8, -30 - i * 6);
    return c;
  });
  const rushPool = pools(rush);
  const CARS = ['#ff4f5e', '#ffb01f', '#8b6cff'];
  const rushBlob = blob(rush, 0.65);

  function drawRush(g, screen, skin) {
    const dist = g.dist;
    const x = g.x * 2;
    const gone = screen === 'revive' || screen === 'over' || (screen === 'dying' && g.dead);
    rushSea(dist);
    rushSides(dist);
    curbs.position.z = 12 + wrap(dist, 4);
    lanes.position.z = 9 + wrap(dist, 4.5);
    arches.forEach((a, i) => { a.position.set(0, -0.2, 14 - wrap(i * 60 + 55 - dist, 120)); });
    rushBalloons.forEach((b, i) => {
      b.position.set([-7.5, 8, -10][i], 3.5 + i + Math.sin(clock + i * 2) * 0.3, 8 - wrap(i * 37 + 30 - dist * 0.6, 100));
    });
    rushClouds.forEach((c) => { c.scale.setScalar(1.1); });
    rushPool.begin();
    for (const r of g.rows) {
      for (const lane of r.blocked) {
        const color = Math.floor(hash(r.z + lane) * 3);
        const m = r.type === 0 ? pooled(rushPool, `car${color}`, () => P.car(CARS[color]))
          : r.type === 1 ? pooled(rushPool, 'barrier', P.barrier) : pooled(rushPool, 'crates', P.crates);
        const k = r.hit ? Math.max(0, g.dist - r.z + 0.7) : 0;     // knocked flying
        m.position.set(lane * 2 + lane * k * 0.5, k * 0.8 - k * k * 0.05, -(r.z - g.dist));
        m.rotation.set(-k * 0.35, 0, -(lane || 1) * k * 0.45);
      }
    }
    for (const it of g.items) {
      const m = it.kind === 'gem' ? pooled(rushPool, 'gem', P.gem, { mat: gemMat, cast: false }) : pooled(rushPool, 'heart', P.heart, { cast: false });
      m.position.set(it.lane * 2, 0.75 + Math.sin(clock * 4 + it.z) * 0.1, -(it.z - g.dist));
      m.rotation.y = clock * 3 + it.z;
    }
    rushPool.end();

    const me = hero(rush, skin);
    const running = screen === 'playing';
    const bob = running ? Math.abs(Math.sin(clock * 14)) * 0.14 : 0;
    me.root.position.set(x, bob, 0);
    me.root.scale.setScalar(1.3);
    const sway = running ? Math.sin(clock * 3.2) * 0.45 : 0.7;       // shows the face now and then
    me.root.rotation.set(0, PI + sway - clamp((g.lane * 2 - x) * 0.45, -0.6, 0.6), clamp((x - g.lane * 2) * 0.18, -0.3, 0.3));
    me.root.visible = !gone && !(g.invuln > 0 && Math.floor(g.invuln * 10) % 2 === 0);
    animateHero(me, clock, { run: running ? 1 : 0, squash: running ? 1 - Math.abs(Math.cos(clock * 14)) * 0.07 : 1 });
    rushBlob.position.set(x, 0.02, 0);
    rushBlob.visible = !gone && low;
    rush.userData.aim(0, 0, -9);
    player.copy(me.root.position);
  }

  // ---------- crowd ----------
  const crowd = makeScene({ fog: 0xffd8c4, shadow: 13 });
  const crowdSea = sea(crowd, 0x4ac8ee, -2.6);
  const crowdSides = sides(crowd, ['tree', 'hut', 'tree', 'house', 'palm'], -2);
  const planks = put(crowd, 'planks', () => model(range(68).map((i) => block(6.8, 0.42, 1.93, 0.08, i % 2 ? '#e9ad66' : '#d5924c', { at: [0, -0.21, -i * 2] }, 1)), 0.035), { cast: false, receive: true });
  const rails = put(crowd, 'rails', () => model(range(33).flatMap((i) => [-1, 1].flatMap((k) => [
    block(0.28, 1.0, 0.28, 0.09, '#9a5f34', { at: [k * 3.5, 0.35, -i * 4] }, 1),
    ball(0.2, '#ffd23f', { at: [k * 3.5, 0.95, -i * 4] }, 10),
    block(0.12, 0.12, 4, 0.05, '#f7e2b5', { at: [k * 3.5, 0.62, -i * 4 - 2] }, 1),
  ])), 0.04), { cast: false });
  const fort = put(crowd, 'castle', P.castle, { cast: false });
  const crowdPool = pools(crowd);
  const lead = blob(crowd, 0.6);

  let army = null;
  function followers(skin) {
    if (army && army.skin === skin) return army;
    if (army) { crowd.remove(army.body, army.line, army.shade); army.body.dispose(); army.line.dispose(); army.shade.dispose(); }
    const m = get(`crowd${skin}`, () => crowdModel(skin));
    const body = new THREE.InstancedMesh(m.geo, crowdMat, MEN);
    const outline = new THREE.InstancedMesh(m.hull, ink(m.outline), MEN);
    outline.instanceMatrix = body.instanceMatrix;
    const shade = new THREE.InstancedMesh(disc, blobMat, MEN);
    body.frustumCulled = outline.frustumCulled = shade.frustumCulled = false;
    for (let i = 0; i < MEN; i++) body.setColorAt(i, tint.setScalar(0.82 + hash(i) * 0.3));
    crowd.add(body, outline, shade);
    army = { skin, body, line: outline, shade };
    return army;
  }

  function label(text, fill, stroke, wpx = 256, hpx = 160, size = 112) {
    const c = document.createElement('canvas');
    c.width = wpx; c.height = hpx;
    const x = c.getContext('2d');
    x.font = `700 ${size}px Fredoka, system-ui, Roboto, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 18; x.strokeStyle = stroke; x.lineJoin = 'round';
    x.strokeText(text, wpx / 2, hpx / 2 + 6);
    x.fillStyle = fill; x.fillText(text, wpx / 2, hpx / 2 + 6);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const panel = new THREE.BoxGeometry(2.96, 1.95, 0.1), face = new THREE.PlaneGeometry(2.9, 1.81);
  const goodMat = flat(0x23b8ff, { transparent: true, opacity: 0.66 });
  const badMat = flat(0xff3f63, { transparent: true, opacity: 0.66 });
  let level = null, built = [], disposables = [];

  function buildLevel(g) {
    built.forEach((o) => crowd.remove(o.node));
    disposables.forEach((d) => d.dispose());
    built = []; disposables = [];
    level = g;
    for (const gate of g.gates) {
      const node = new THREE.Group();
      put(node, 'gate', P.gatePosts);
      for (const [side, x] of [[gate.left, -1.65], [gate.right, 1.65]]) {
        const good = side.op === '+' || side.op === 'x';
        const glass = new THREE.Mesh(panel, good ? goodMat : badMat);
        glass.position.set(x, 1.25, 0);
        const sign = { '+': '+', '-': '\u2212', x: '\u00d7', '/': '\u00f7' }[side.op];
        const tex = label(sign + side.val, '#ffffff', good ? '#0a5a9e' : '#96102c');
        const mat = flat(0xffffff, { map: tex, transparent: true, depthWrite: false });
        disposables.push(mat, tex);
        const text = new THREE.Mesh(face, mat);
        text.position.set(x, 1.25, 0.08);
        node.add(glass, text);
      }
      crowd.add(node);
      built.push({ node, z: gate.z, gate });
    }
    for (const o of g.obstacles) {
      const node = new THREE.Group();
      const spin = put(node, 'roller', P.roller);
      spin.position.y = 0.66;
      blob(node, 1).position.y = 0.02;
      crowd.add(node);
      built.push({ node, z: o.z, ob: o, spin });
    }
  }

  const boss = new THREE.Group();
  crowd.add(boss);
  const bossMesh = put(boss, 'boss', P.bossBody, { mat: bossMat });
  const arms = [-1, 1].map((k) => {
    const arm = put(boss, 'arm', P.bossArm);
    arm.position.set(k * 1.35, 1.75, 0.2);
    arm.scale.x = k;
    return arm;
  });
  blob(boss, 1.9).position.y = 0.03;
  const hpMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  const hpSprite = new THREE.Sprite(hpMat);
  hpSprite.scale.set(2.8, 1.4, 1);
  hpSprite.position.y = 4.75;
  boss.add(hpSprite);
  let hpShown = -1, hpAt = 0, hitAt = -9;

  function drawCrowd(g, screen, skin) {
    if (g !== level) { buildLevel(g); hpShown = -1; }
    const dist = g.z;
    const x = g.x;
    crowdSea(dist);
    crowdSides(dist);
    planks.position.z = 12 + wrap(dist, 4);
    rails.position.z = 12 + wrap(dist, 4);
    const gone = screen === 'revive' || screen === 'over';
    const total = (gone && g.dead) || (screen === 'dying' && g.dead) ? 0 : g.count;
    const n = Math.min(MEN, Math.max(0, total - 1));
    const fight = g.fighting ? 1 : 0;
    const moving = screen === 'playing' ? 1 : 0;
    const troop = followers(skin);
    const depth = 0.3 * Math.sqrt(n);
    for (let i = 0; i < n; i++) {
      const r = 0.34 * Math.sqrt(i + 1.4), a = i * 2.39996;
      const px = clamp(x + Math.cos(a) * r, -3.1, 3.1);
      const pz = 0.45 + Math.sin(a) * r * 0.9 - fight * (1.3 + Math.abs(Math.sin(clock * 9 + i)) * 0.5);
      const bob = Math.abs(Math.sin(clock * 11 + i * 1.7)) * 0.17 * (moving || fight);
      dummy.position.set(px, bob, pz);
      dummy.rotation.set(0, PI + Math.sin(i * 7) * 0.22, Math.sin(clock * 11 + i) * 0.09 * moving);
      dummy.scale.setScalar(0.5);
      dummy.updateMatrix();
      troop.body.setMatrixAt(i, dummy.matrix);
      dummy.position.set(px, 0.02, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.3);
      dummy.updateMatrix();
      troop.shade.setMatrixAt(i, dummy.matrix);
    }
    troop.body.count = troop.line.count = troop.shade.count = n;
    troop.body.instanceMatrix.needsUpdate = troop.shade.instanceMatrix.needsUpdate = true;

    const me = hero(crowd, skin);
    const lz = 0.45 - depth - 0.45 - fight * 1.5;
    me.root.visible = total > 0;
    me.root.position.set(x, moving ? Math.abs(Math.sin(clock * 12)) * 0.16 : 0, lz);
    me.root.scale.setScalar(0.85);
    me.root.rotation.set(0, PI - clamp((g.tx - x) * 0.4, -0.5, 0.5), 0);
    animateHero(me, clock, { run: moving || fight, squash: 1 });
    lead.position.set(x, 0.03, lz);
    lead.visible = total > 0 && low;

    for (const b of built) {
      const z = -(b.z - g.z);
      b.node.position.z = z;
      b.node.visible = z < 5 && z > -75 && !(b.gate && b.gate.done);
      if (b.ob) { b.node.position.x = obstacleX(b.ob, g.t); b.spin.rotation.x = clock * 6; }
    }
    crowdPool.begin();
    for (const it of g.items) {
      const m = pooled(crowdPool, 'gem', P.gem, { mat: gemMat, cast: false });
      m.position.set(it.x, 0.65, -(it.z - g.z));
      m.rotation.y = clock * 3 + it.z;
    }
    crowdPool.end();

    boss.visible = g.boss.hp > 0 && g.boss.z - g.z < 72;
    boss.position.set(fight ? Math.sin(clock * 31) * 0.08 : 0, Math.abs(Math.sin(clock * 3)) * 0.12, -(g.boss.z - g.z) - 0.8);
    boss.scale.setScalar(0.9 + 0.45 * (g.boss.hp / g.boss.start));
    arms.forEach((arm, i) => { arm.rotation.z = (i ? 1 : -1) * Math.sin(clock * (fight ? 15 : 2.5) + (fight ? i * 2 : 0)) * (fight ? 0.75 : 0.16); });
    if (g.boss.hp !== hpShown && boss.visible && (!g.fighting || clock - hpAt > 0.1)) {
      if (hpShown > g.boss.hp) hitAt = clock;
      hpShown = g.boss.hp;
      hpAt = clock;
      hpMat.map?.dispose();
      hpMat.map = label(String(hpShown), '#ffffff', '#3b0752', 256, 128, 96);
      hpMat.needsUpdate = true;
    }
    bossMesh.material = clock - hitAt < 0.05 ? flashMat : bossMat;
    fort.position.set(0, -0.3, -(g.boss.z - g.z) - 11);
    fort.visible = g.boss.z - g.z < 85;
    crowd.userData.aim(0, 0, -9);
    player.set(x, 0.4, lz + depth * 0.5);
  }

  // ---------- camera and frame ----------
  const look = new THREE.Vector3();
  function placeCamera(view, screen, g) {
    camera.fov = FOV[view] - Math.sin((punchT / 0.25) * PI) * 2.4;
    camera.updateProjectionMatrix();
    const tanV = Math.tan((camera.fov * PI) / 360), tanH = tanV * camera.aspect;
    if (view === 'menu') {
      const d = Math.max(2.75 / tanH, 4.3 / tanV);
      look.set(0, 1.0, 0);
      camera.position.set(0, 1.0 + d * 0.22, d);
    } else if (view === 'hop') {
      const d = Math.max(3.65 / tanH, 8 / tanV);
      look.set(0, g.cam + 1, 0);
      camera.position.set(0, g.cam + 1 + d * 0.2, d);
    } else {
      const k = Math.max(1, (3.7 / tanH + 5.5) / 14.2);
      look.set(0, 0.6, -6);
      camera.position.set(0, 0.6 + (view === 'rush' ? 4.8 : 6.8) * k, -6 + (view === 'rush' ? 12.4 : 13.2) * k);
    }
    if (shakeT > 0) {
      camera.position.x += (Math.random() - 0.5) * shakeT * 1.4;
      camera.position.y += (Math.random() - 0.5) * shakeT * 1.4;
    }
    camera.lookAt(look);
    // shift the picture up so it is not hidden behind the menu buttons
    if (screen === 'home') camera.setViewOffset(w, h, 0, h * 0.07, w, h);
    else if (screen === 'skins') camera.setViewOffset(w, h, 0, h * 0.25, w, h);
    else camera.clearViewOffset();
  }

  function resize(width, height) {
    w = width; h = height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render({ mode, screen, game, dt, skin, record }) {
    clock += dt;
    shakeT = Math.max(0, shakeT - dt);
    punchT = Math.max(0, punchT - dt);
    const inMenu = screen === 'home' || screen === 'skins' || screen === 'settings';
    const view = inMenu ? 'menu' : mode;
    const scene = { menu, hop: sky, rush, crowd }[view];
    if (pMesh.parent !== scene) { scene.add(pMesh); parts.length = 0; }
    if (inMenu) drawMenu(mode, skin);
    else if (mode === 'hop') drawHop(game, screen, skin, record);
    else if (mode === 'rush') drawRush(game, screen, skin);
    else drawCrowd(game, screen, skin);
    drawParticles(dt);
    placeCamera(view, screen, game);
    renderer.render(scene, camera);
    lastScene = scene;
    // slow phone: give up shadows and some sharpness to stay smooth
    if (!low && screen === 'playing' && dt > 0 && !window.__hq) {
      fpsT += dt; fpsN += 1;
      if (fpsT > 3) {
        if (fpsN / fpsT < 40) {
          low = true;
          suns.forEach((s) => { s.castShadow = false; });
          resize(w, h);
        }
        fpsT = fpsN = 0;
      }
    }
  }

  // ---------- pictures of the characters for the shop ----------
  const thumbs = {};
  let studio = null, studioCam = null;
  function thumbnail(i, size = 200) {
    const key = `${i}@${size}`;
    if (thumbs[key]) return thumbs[key];
    if (!studio) {
      studio = makeScene({ shadow: 2 });
      studioCam = new THREE.PerspectiveCamera(21, 1, 0.5, 30);
      studioCam.position.set(0, 1.45, 6);
      studioCam.lookAt(0, 0.84, 0);
    }
    const model3d = makeHero(i);
    model3d.root.rotation.y = 0.38;
    studio.add(model3d.root);
    const ratio = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.render(studio, studioCam);
    thumbs[key] = canvas.toDataURL();
    studio.remove(model3d.root);
    model3d.root.traverse((o) => o.geometry?.dispose());
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    if (lastScene) renderer.render(lastScene, camera);
    return thumbs[key];
  }

  const projected = new THREE.Vector3();
  return {
    resize, render, thumbnail,
    shake: () => { shakeT = 0.35; },
    punch: () => { punchT = 0.25; },
    burst: (color, n, speed) => burst(player, color, n, speed),
    confetti: () => burst(projected.set(player.x, player.y + 1.5, player.z), ['#ffd23f', '#3ff0ff', '#ff5c8a', '#8cff66'], 140, 9),
    clear: () => { parts.length = 0; shakeT = 0; },
    // screen position of a point above the player
    project(height = 1.6) {
      projected.copy(player); projected.y += height; projected.project(camera);
      return { x: (projected.x * 0.5 + 0.5) * w, y: (-projected.y * 0.5 + 0.5) * h };
    },
  };
}
