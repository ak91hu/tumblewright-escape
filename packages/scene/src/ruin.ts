import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { rng, type Builder, type V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';

const vec = (p: V3) => new THREE.Vector3(...p);

/** Round beam or cable along a polyline; `taper` scales its radius from 0 at the start to 1 at the end. */
export function tube(b: Builder, m: MaterialName, pts: V3[], r: number, segs = 6, taper: (t: number) => number = () => 1) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [], side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  let length = 0;
  pts.forEach((p, i) => {
    const a = vec(pts[Math.max(0, i - 1)]), c = vec(pts[Math.min(pts.length - 1, i + 1)]);
    dir.copy(c).sub(a).normalize();
    side.crossVectors(dir, Math.abs(dir.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).normalize();
    up.crossVectors(side, dir);
    if (i) length += vec(p).distanceTo(vec(pts[i - 1]));
    const w = r * taper(i / (pts.length - 1));
    for (let k = 0; k <= segs; k++) {
      const t = (k / segs) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t));
      pos.push(p[0] + n.x * w, p[1] + n.y * w, p[2] + n.z * w); nor.push(n.x, n.y, n.z); uv.push((k / segs) * r * 6.28, length);
      if (i && k < segs) { const q = (i - 1) * (segs + 1) + k; idx.push(q, q + segs + 1, q + 1, q + 1, q + segs + 1, q + segs + 2); }
    }
  });
  b.mesh(m, pos, uv, idx, [0, 0, 0], [0, 0, 0], nor);
}

export const sag = (p: V3, q: V3, depth: number, n = 14): V3[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n;
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t - depth * 4 * t * (1 - t)];
});

/** Square beam between two points. */
export function strut(b: Builder, m: MaterialName, p: V3, q: V3, w: number, d: number) {
  const a = vec(p), e = vec(q).sub(a), g = new THREE.BoxGeometry(w, d, e.length());
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), e.clone().normalize()));
  b.add(m, g, a.addScaledVector(e, 0.5).toArray());
}

/** Side profile [y, z] extruded across x. */
export function extrude(b: Builder, m: MaterialName, pts: [number, number][], width: number, bevel: number, at: V3 = [0, 0, 0], yaw = 0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(y, z))), { depth: width - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevel ? 3 : 0, bevelEnabled: bevel > 0, curveSegments: 6 });
  g.translate(0, 0, -(width - 2 * bevel) / 2).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  g.setIndex([...Array(g.attributes.position.count).keys()]);
  b.add(m, g, at, [0, 0, yaw]);
}

/** Broken slabs resting on the ground: [x, y, size]. Flat faces, sheared corners, and steel that sticks out of the large ones. */
export function rocks(b: Builder, m: MaterialName, pts: V3[], seed: number, z = 0) {
  const r = rng(seed), turn = new THREE.Matrix4(), normal = new THREE.Vector3();
  for (const [x, y, s] of pts) {
    const half = [s * (0.8 + 0.5 * r()), s * (0.55 + 0.4 * r()), s * (0.2 + 0.3 * r())], cut: THREE.Vector3[] = [];
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      // One corner in three has broken off and leaves an edge along each axis.
      const lost = r() < 0.34 ? 0.35 + 0.4 * r() : 0.06 + 0.1 * r();
      for (let c = 0; c < 3; c++) cut.push(new THREE.Vector3(...[i, j, k].map((v, d) => v * half[d] * (d === c ? 1 - lost * (0.6 + 0.8 * r()) : 1 - 0.05 * r())) as V3));
    }
    const g = new ConvexGeometry(cut).applyMatrix4(turn.makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 0.7, (r() - 0.5) * 0.7, r() * 6.3)));
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      normal.fromBufferAttribute(n, i);
      const [a, c, d] = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)], flat = d >= a && d >= c;
      uv.set([x + (flat || c > a ? p.getX(i) : p.getY(i)), y + (flat ? p.getY(i) : p.getZ(i))], i * 2);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex([...Array(p.count).keys()]);
    g.computeBoundingBox();
    const low = z - g.boundingBox!.min.z - s * 0.08;
    b.add(m, g, [x, y, low]);
    if (s > 0.24 && m !== 'gutted') for (let k = 0; k < 3; k++) {
      const a = r() * 6.3, l = s * (0.7 + 0.8 * r()), h = low + (r() - 0.4) * half[2], c = [Math.cos(a), Math.sin(a)], bend = (r() - 0.3) * l * 0.7;
      tube(b, 'rust', [[x + c[0] * s * 0.3, y + c[1] * s * 0.3, h], [x + c[0] * (s * 0.5 + l * 0.5), y + c[1] * (s * 0.5 + l * 0.5), h + bend * 0.25], [x + c[0] * (s * 0.5 + l), y + c[1] * (s * 0.5 + l), h + bend]], 0.007 + s * 0.004, 4);
    }
  }
}

/** Slivers of broken glass on the ground. */
export function shards(b: Builder, m: MaterialName, [x0, x1]: [number, number], [y0, y1]: [number, number], n: number, seed: number, size: [number, number] = [0.02, 0.09]) {
  const r = rng(seed), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const cx = x0 + (x1 - x0) * r() ** 1.6, cy = y0 + (y1 - y0) * r(), s = size[0] + (size[1] - size[0]) * r(), a0 = r() * 6.28;
    for (let k = 0; k < 3; k++) {
      const a = a0 + k * 2.1 + (r() - 0.5) * 0.8, q = s * (0.5 + 0.5 * r());
      pos.push(cx + q * Math.cos(a), cy + q * Math.sin(a), 0.004 + 0.012 * r());
      uv.push(0, 0);
    }
    idx.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  b.mesh(m, pos, uv, idx);
}

/** Curved, tapered blades in one mesh; `sample` returns a root or nothing. */
export function weeds(b: Builder, sample: (r: () => number) => V3 | undefined, n: number, [h0, h1]: [number, number], seed: number, width = 0.012) {
  const r = rng(seed), pos: number[] = [], uv: number[] = [], idx: number[] = [], color: number[] = [];
  // Grass stands in tufts, a few blades from one root.
  let tuft: V3 | undefined, left = 0;
  for (let i = 0; i < n; i++) {
    if (left-- <= 0) { tuft = sample(r); left = Math.floor(r() * 6); }
    if (!tuft) continue;
    const root: V3 = [tuft[0] + (r() - 0.5) * 0.035, tuft[1] + (r() - 0.5) * 0.035, tuft[2]];
    const h = h0 + (h1 - h0) * r(), yaw = r() * 6.28, lean = 0.15 + 0.55 * r(), w = width * (0.7 + 0.7 * r()), dx = Math.cos(yaw), dy = Math.sin(yaw), first = pos.length / 3, t0 = r();
    const c: V3 = [0.1 + 0.14 * t0, 0.13 + 0.11 * t0, 0.04 + 0.05 * t0];
    for (let k = 0; k < 3; k++) {
      const t = k / 2, off = lean * h * t * t * 0.55, ww = (w * (1 - 0.9 * t)) / 2;
      for (const s of [-1, 1]) {
        pos.push(root[0] + dx * off - s * dy * ww, root[1] + dy * off + s * dx * ww, root[2] + h * t * (1 - 0.18 * lean * t));
        uv.push(s, t);
        color.push(...c);
      }
    }
    idx.push(first, first + 1, first + 3, first, first + 3, first + 2, first + 2, first + 3, first + 5, first + 2, first + 5, first + 4);
  }
  b.mesh('weeds', pos, uv, idx, [0, 0, 0], [0, 0, 0], null, color);
}
