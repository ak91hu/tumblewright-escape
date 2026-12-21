import * as THREE from 'three';
import { rng, type Builder, type V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';

const vec = (p: V3) => new THREE.Vector3(...p);

/** Round beam or cable along a polyline. */
export function tube(b: Builder, m: MaterialName, pts: V3[], r: number, segs = 6) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [], side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  let length = 0;
  pts.forEach((p, i) => {
    const a = vec(pts[Math.max(0, i - 1)]), c = vec(pts[Math.min(pts.length - 1, i + 1)]);
    dir.copy(c).sub(a).normalize();
    side.crossVectors(dir, Math.abs(dir.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).normalize();
    up.crossVectors(side, dir);
    if (i) length += vec(p).distanceTo(vec(pts[i - 1]));
    for (let k = 0; k <= segs; k++) {
      const t = (k / segs) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t));
      pos.push(p[0] + n.x * r, p[1] + n.y * r, p[2] + n.z * r); nor.push(n.x, n.y, n.z); uv.push((k / segs) * r * 6.28, length);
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

/** Broken concrete resting on the ground: [x, y, size]. */
export function rocks(b: Builder, m: MaterialName, pts: V3[], seed: number, z = 0) {
  const r = rng(seed);
  for (const [x, y, s] of pts) {
    const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position, squash = 0.45 + 0.35 * r(), moved = new Map<string, V3>();
    for (let i = 0; i < p.count; i++) {
      const id = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
      if (!moved.has(id)) moved.set(id, [0.75 + 0.5 * r(), 0.75 + 0.5 * r(), squash * (0.8 + 0.4 * r())]);
      const k = moved.get(id)!;
      p.setXYZ(i, p.getX(i) * k[0], p.getY(i) * k[1], p.getZ(i) * k[2]);
    }
    g.computeVertexNormals();
    g.setIndex([...Array(p.count).keys()]);
    b.add(m, g, [x, y, z + s * squash * 0.7]);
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
  for (let i = 0; i < n; i++) {
    const root = sample(r);
    if (!root) continue;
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
