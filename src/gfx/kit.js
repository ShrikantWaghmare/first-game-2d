// The cartoon look: toon shading, ink outlines and small shape builders.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const INK = '#33185c';

const ramp = new THREE.DataTexture(new Uint8Array([125, 170, 228, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export const toon = (color, extra) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });
export const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
export const paint = toon(0xffffff, { vertexColors: true });          // colours live in the geometry
export const glow = flat(0xffffff, { vertexColors: true });

const inks = new Map();
export function ink(size) {                 // back faces pushed outwards = a comic outline
  let m = inks.get(size);
  if (!m) {
    m = flat(INK, { side: THREE.BackSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.outline = { value: size };
      shader.vertexShader = `uniform float outline;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize( normal ) * outline;')}`;
    };
    m.customProgramCacheKey = () => 'ink';
    inks.set(size, m);
  }
  return m;
}

const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler();
const pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();

// A coloured, positioned piece that can be merged with others.
export function shape(geometry, color, { at = [0, 0, 0], size = 1, rot = [0, 0, 0] } = {}) {
  let g = geometry;
  if (g.index) { g = geometry.toNonIndexed(); geometry.dispose(); }
  g.deleteAttribute('uv');
  g.clearGroups();
  if (typeof size === 'number') scl.setScalar(size); else scl.fromArray(size);
  g.applyMatrix4(matrix.compose(pos.fromArray(at), quat.setFromEuler(euler.set(rot[0], rot[1], rot[2])), scl));
  col.set(color);
  const n = g.attributes.position.count, colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export const ball = (r, color, o, seg = 18) => shape(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.75))), color, o);
export const block = (w, h, d, radius, color, o, seg = 2) => shape(new RoundedBoxGeometry(w, h, d, seg, radius), color, o);
export const tube = (top, bottom, h, color, o, seg = 16) => shape(new THREE.CylinderGeometry(top, bottom, h, seg), color, o);
export const cone = (r, h, color, o, seg = 14) => shape(new THREE.ConeGeometry(r, h, seg), color, o);
export const ring = (r, thick, color, o, arc = Math.PI * 2, seg = 28) => shape(new THREE.TorusGeometry(r, thick, 8, seg, arc), color, o);
export const line = (points, thick, color, seg = 14) => shape(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, thick, 6), color,
);

// Outlines need normals that are continuous across hard edges, or the ink line splits there.
function hullGeometry(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const sums = new Map(), keys = new Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
    keys[i] = key;
    let s = sums.get(key);
    if (!s) sums.set(key, (s = new THREE.Vector3()));
    s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i);
  }
  for (const s of sums.values()) s.normalize();
  const normals = new Float32Array(p.count * 3);
  keys.forEach((key, i) => sums.get(key).toArray(normals, i * 3));
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', p);
  hull.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return hull;
}

// A reusable model: built once, placed as often as needed.
export function model(parts, outline = 0.05) {
  const geo = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return { geo, hull: outline ? hullGeometry(geo) : null, outline };
}

export function place(m, parent, { at, mat = paint, cast = true, receive = false } = {}) {
  const mesh = new THREE.Mesh(m.geo, mat);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  if (m.hull) mesh.add(new THREE.Mesh(m.hull, ink(m.outline)));
  if (at) mesh.position.set(at[0], at[1], at[2]);
  parent?.add(mesh);
  return mesh;
}
