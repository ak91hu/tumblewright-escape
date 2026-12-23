// Breaks a closed shell into pieces: cells around random points on its surface. Where a piece broke off it gets a face,
// so that thick glass and the wall of a pot show their thickness.
import * as THREE from 'three';

const EPS = 1e-6, key = (p) => `${Math.round(p.x * 2e5)},${Math.round(p.y * 2e5)},${Math.round(p.z * 2e5)}`;
const between = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), u: a.u.clone().lerp(b.u, t) });

/** Keeps the part of every polygon with dot(normal, p) <= at, and closes the cut. */
function clip(polygons, normal, at) {
  const out = [], cuts = [];
  for (const q of polygons) {
    const d = q.map((v) => v.p.dot(normal) - at);
    if (d.every((v) => v <= EPS)) { out.push(q); continue; }
    if (d.every((v) => v >= -EPS)) continue;
    const kept = [], edge = [];
    q.forEach((v, i) => {
      const j = (i + 1) % q.length;
      if (d[i] <= EPS) { kept.push(v); if (d[i] >= -EPS) edge.push(v.p); }
      if ((d[i] < -EPS && d[j] > EPS) || (d[i] > EPS && d[j] < -EPS)) { const c = between(v, q[j], d[i] / (d[i] - d[j])); kept.push(c); edge.push(c.p); }
    });
    if (kept.length > 2) out.push(kept);
    if (edge.length >= 2 && edge[0].distanceTo(edge.at(-1)) > EPS) cuts.push([edge[0], edge.at(-1)]);
  }
  return [...out, ...cap(cuts, normal)];
}

/** Triangles that fill the outlines of a cut. */
function cap(cuts, normal) {
  if (cuts.length < 3) return [];
  const next = new Map(), loops = [];
  for (const [a, b] of cuts) for (const [from, to] of [[a, b], [b, a]]) { const k = key(from); if (!next.has(k)) next.set(k, []); next.get(k).push({ p: to, k: key(to) }); }
  const used = new Set(), pair = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const [a] of cuts) {
    const loop = [];
    for (let p = a, k = key(a); ;) {
      const step = next.get(k)?.find((s) => s.k !== k && !used.has(pair(k, s.k)));
      if (!step) break;
      used.add(pair(k, step.k));
      loop.push(p);
      ({ p, k } = step);
    }
    if (loop.length > 2) loops.push(loop);
  }
  const u = new THREE.Vector3(Math.abs(normal.x) > 0.8 ? 0 : 1, Math.abs(normal.x) > 0.8 ? 1 : 0, 0).cross(normal).normalize(), v = normal.clone().cross(u);
  const flat = loops.map((points) => { const q = points.map((p) => new THREE.Vector2(p.dot(u), p.dot(v))); if (THREE.ShapeUtils.isClockWise(q)) { q.reverse(); points.reverse(); } return { points, q, area: Math.abs(THREE.ShapeUtils.area(q)) }; }).filter((l) => l.area > 1e-9).sort((a, b) => b.area - a.area);
  const inside = (p, q) => { let hit = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i].y > p.y !== q[j].y > p.y && p.x < ((q[j].x - q[i].x) * (p.y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) hit = !hit; return hit; };
  const shapes = [];
  for (const l of flat) { const around = shapes.find((s) => inside(l.q[0], s.q)); if (around) around.holes.push(l); else shapes.push({ ...l, holes: [] }); }
  return shapes.flatMap(({ points, q, holes }) => {
    const all = [...points, ...holes.flatMap((h) => h.points)], flat = [...q, ...holes.flatMap((h) => h.q)];
    return THREE.ShapeUtils.triangulateShape(q, holes.map((h) => h.q)).map((t) => {
      const [a, b, c] = t.map((i) => ({ p: all[i].clone(), n: normal.clone(), u: flat[i].clone() }));
      return b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).dot(normal) < 0 ? [a, c, b] : [a, b, c];
    });
  });
}

/** Parts that do not touch each other are pieces of their own. */
function apart(polygons) {
  const parent = new Map(), find = (k) => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  for (const q of polygons) { for (const v of q) { const k = key(v.p); if (!parent.has(k)) parent.set(k, k); } for (const v of q) parent.set(find(key(v.p)), find(key(q[0].p))); }
  const groups = new Map();
  for (const q of polygons) { const k = find(key(q[0].p)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  return [...groups.values()];
}
const area = (q) => { let n = 0; for (let i = 2; i < q.length; i++) n += q[1 - 1].p.clone().sub(q[i].p).cross(q[i - 1].p.clone().sub(q[i].p)).length() / 2; return n; };

/** `count` pieces of a geometry, largest first, each around its own middle: [{ at, geometry, share }]. */
export function shatter(g, count, random) {
  const { position, normal, uv } = g.attributes, index = g.index, polygons = [], n = index ? index.count : position.count;
  for (let i = 0; i < n; i += 3) {
    const q = [0, 1, 2].map((k) => { const j = index ? index.getX(i + k) : i + k; return { p: new THREE.Vector3().fromBufferAttribute(position, j), n: new THREE.Vector3().fromBufferAttribute(normal, j), u: new THREE.Vector2().fromBufferAttribute(uv, j) }; });
    if (area(q) > 1e-11) polygons.push(q);
  }
  const areas = polygons.map(area), total = areas.reduce((a, b) => a + b, 0), seeds = [];
  const pick = () => { let r = random() * total, i = 0; while (i < areas.length - 1 && (r -= areas[i]) > 0) i++; const [a, b, c] = polygons[i], s = Math.sqrt(random()), t = random(); return a.p.clone().multiplyScalar(1 - s).addScaledVector(b.p, s * (1 - t)).addScaledVector(c.p, s * t); };
  // A few tries for each point: no two of them right beside each other, but large and small pieces.
  while (seeds.length < count) seeds.push(Array.from({ length: 3 }, pick).sort((a, b) => Math.min(...seeds.map((s) => s.distanceTo(b)), 9) - Math.min(...seeds.map((s) => s.distanceTo(a)), 9))[0]);
  const pieces = seeds.flatMap((s) => {
    let left = polygons;
    for (const o of seeds) if (o !== s && left.length) { const d = o.clone().sub(s), middle = o.clone().add(s).multiplyScalar(0.5); left = clip(left, d.normalize(), d.dot(middle)); }
    return apart(left);
  });
  return pieces.map((qs) => {
    const at = new THREE.Vector3(), size = qs.reduce((m, q) => { const a = area(q); for (const v of q) at.addScaledVector(v.p, a / q.length); return m + a; }, 0);
    at.divideScalar(size || 1);
    const pos = [], nor = [], tex = [];
    for (const q of qs) for (let i = 2; i < q.length; i++) for (const v of [q[0], q[i - 1], q[i]]) { pos.push(v.p.x - at.x, v.p.y - at.y, v.p.z - at.z); nor.push(v.n.x, v.n.y, v.n.z); tex.push(v.u.x, v.u.y); }
    const geometry = new THREE.BufferGeometry();
    for (const [name, list, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', tex, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, k));
    return { at, geometry, share: size / total };
  }).filter((p) => p.share > 0.004).sort((a, b) => b.share - a.share);
}

/** Corners that span a piece: the farthest point in each of 32 directions. */
export function hull(geometry) {
  const p = geometry.attributes.position, found = new Set();
  for (let k = 0; k < 32; k++) {
    const y = 1 - (2 * (k + 0.5)) / 32, r = Math.sqrt(1 - y * y), a = k * 2.39996, x = r * Math.cos(a), z = r * Math.sin(a);
    let best = 0, most = -Infinity;
    for (let i = 0; i < p.count; i++) { const d = p.getX(i) * x + p.getY(i) * y + p.getZ(i) * z; if (d > most + 1e-7) { most = d; best = i; } }
    found.add([p.getX(best), p.getY(best), p.getZ(best)].map((v) => +v.toFixed(4)).join());
  }
  return [...found].flatMap((s) => s.split(',').map(Number));
}
