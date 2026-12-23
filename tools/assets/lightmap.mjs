// Second texture coordinates for baked light. Every part of the listed materials is cut into flat charts, which are
// packed into one picture per stage. A chart is a projection, so the simpler levels of a part use the same one.
import * as THREE from 'three';

/** Size of the picture and wanted texels per metre. The large surfaces are listed; everything else is lit by probes. */
export const LIGHTMAPS = {
  office: { size: [2048, 1024], texels: { carpet: 20, wall: 16, ceiling: 12, tileDark: 16, accent: 16, laminate: 32, oak: 32 } },
  stairs: { size: [1024, 1024], texels: { stairPaint: 14, stairConcrete: 14 } },
  sorting: { size: [1024, 512], texels: { epoxy: 46, wall: 26, accent: 26, ceiling: 20 } },
  suite: { size: [1024, 512], texels: { parquet: 50, wall: 26, accent: 26, ceiling: 20, laminate: 30 } },
  dispatch: { size: [1024, 512], texels: { checker: 46, plasterWarm: 26 } },
  studio: { size: [1024, 512], texels: { paleFloor: 46, brickWhite: 26, coral: 26, wall: 20 } },
  canteen: { size: [1024, 512], texels: { parquet: 44, plasterWarm: 26, matTeal: 26, brickWhite: 26, wall: 20 } },
  street: { size: [1024, 1024], texels: { asphalt: 8, paving: 8, sidewalk: 10, mud: 6, curb: 8, lobbyWall: 10, lobbyFloor: 12, lobbyCeiling: 8, plywood: 12 } },
};
/** Places that are baked at twice this size: Standard and High load that picture after the start, Lite only the small one. */
export const FINE = ['office', 'sorting', 'suite', 'dispatch', 'studio', 'canteen'];
/** Texels between two charts. */
const GAP = 4;

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
function triangles(g, visit) {
  const p = g.attributes.position, ix = g.index, count = ix ? ix.count : p.count;
  for (let i = 0; i < count; i += 3) {
    const v = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
    A.fromBufferAttribute(p, v[0]); B.fromBufferAttribute(p, v[1]); C.fromBufferAttribute(p, v[2]);
    N.copy(B).sub(A).cross(C.clone().sub(A));
    const area = N.length() / 2;
    N.normalize();
    visit(v, area, N);
  }
}

/** Planes that a part is projected on: no triangle is tilted by more than about 53 degrees against its plane. */
function charts(g) {
  const all = [], out = [];
  triangles(g, (v, area, n) => { if (area > 1e-9) all.push({ v, area, n: n.clone() }); });
  all.sort((a, b) => b.area - a.area);
  const p = g.attributes.position;
  for (const t of all) {
    let c = out.find((o) => o.n.dot(t.n) > 0.6);
    if (!c) {
      // The longest edge of the largest triangle lies along the picture; boxes fill their rectangle that way.
      const [a, b, d] = t.v.map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
      const edges = [b.clone().sub(a), d.clone().sub(b), a.clone().sub(d)].sort((x, y) => y.length() - x.length());
      // Of a right triangle that is the second longest edge, because the longest is the diagonal.
      const u = edges[1].addScaledVector(t.n, -edges[1].dot(t.n)).normalize();
      out.push((c = { n: t.n, u, v: t.n.clone().cross(u), lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }));
    }
    for (const i of t.v) {
      A.fromBufferAttribute(p, i);
      [c.u, c.v].forEach((axis, k) => { const d = A.dot(axis); c.lo[k] = Math.min(c.lo[k], d); c.hi[k] = Math.max(c.hi[k], d); });
    }
  }
  return out;
}

/** Places rectangles along a skyline, each at the lowest spot that takes it; returns false when they do not fit. */
function pack(list, [width, height], scale) {
  for (const c of list) {
    // A strip that is longer than the picture gets fewer texels, not the whole stage.
    c.scale = Math.min(c.texels * scale, (width - GAP - 2) / Math.max(c.hi[0] - c.lo[0], c.hi[1] - c.lo[1]));
    let w = Math.max(1, (c.hi[0] - c.lo[0]) * c.scale), h = Math.max(1, (c.hi[1] - c.lo[1]) * c.scale);
    c.turned = h > w;
    if (c.turned) [w, h] = [h, w];
    c.w = Math.ceil(w) + 1; c.h = Math.ceil(h) + 1;
  }
  let line = [{ x: 0, y: 0, w: width }];
  for (const c of [...list].sort((a, b) => b.h - a.h || b.w - a.w)) {
    const w = c.w + GAP, h = c.h + GAP;
    let best;
    line.forEach(({ x }, i) => {
      if (x + w > width) return;
      let y = 0;
      for (let k = i; k < line.length && line[k].x < x + w; k++) y = Math.max(y, line[k].y);
      if (!best || y < best.y) best = { x, y };
    });
    if (!best || best.y + h > height) return false;
    c.x = best.x + GAP / 2; c.y = best.y + GAP / 2;
    const end = best.x + w, next = [];
    for (const s of line) {
      if (s.x < best.x) next.push({ x: s.x, y: s.y, w: Math.min(s.w, best.x - s.x) });
      if (s.x + s.w > end) { const x = Math.max(s.x, end); next.push({ x, y: s.y, w: s.x + s.w - x }); }
    }
    line = [...next, { x: best.x, y: best.y + h, w }].sort((m, n) => m.x - n.x);
  }
  return true;
}

/** Charts of every part of a stage: Map(material -> one list per part). `parts` holds the finest level. */
export function atlas(stage, parts) {
  const { size, texels } = LIGHTMAPS[stage], out = new Map(), all = [];
  for (const name of Object.keys(texels)) {
    const list = parts.get(name).map((g) => charts(g));
    out.set(name, list);
    for (const c of list.flat()) { c.texels = texels[name]; all.push(c); }
  }
  let scale = 1;
  while (!pack(all, size, scale)) scale *= 0.98;
  const used = all.reduce((n, c) => n + c.w * c.h, 0) / (size[0] * size[1]);
  console.log(`${stage}: ${all.length} charts, ${(scale * 100).toFixed(0)}% of the wanted density, ${(used * 100).toFixed(0)}% of ${size.join(' x ')} filled`);
  return out;
}

/** The part with its second coordinates as `uv1`. Vertices that belong to several charts are doubled. */
export function unwrap(g, list, [width, height]) {
  const p = g.attributes.position, seen = new Map(), from = [], uv = [], index = [];
  triangles(g, (v, _area, n) => {
    const c = list.reduce((a, b) => (b.n.dot(n) > a.n.dot(n) ? b : a)), k = list.indexOf(c);
    for (const i of v) {
      const key = i * list.length + k;
      if (!seen.has(key)) {
        seen.set(key, from.length);
        from.push(i);
        A.fromBufferAttribute(p, i);
        let s = (A.dot(c.u) - c.lo[0]) * c.scale + 0.5, t = (A.dot(c.v) - c.lo[1]) * c.scale + 0.5;
        if (c.turned) [s, t] = [t, s];
        uv.push(Math.min(1, Math.max(0, (c.x + s) / width)), Math.min(1, Math.max(0, (c.y + t) / height)));
      }
      index.push(seen.get(key));
    }
  });
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const to = new Float32Array(from.length * a.itemSize);
    from.forEach((i, j) => { for (let k = 0; k < a.itemSize; k++) to[j * a.itemSize + k] = a.getComponent(i, k); });
    out.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize));
  }
  out.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(uv), 2));
  return out.setIndex(index);
}

/** Gives all levels of the listed materials their second coordinates. `levels` are maps from material to parts. */
export function addLightmap(stage, levels) {
  const sheet = atlas(stage, levels[0]), { size } = LIGHTMAPS[stage];
  for (const parts of levels) for (const [name, lists] of sheet) parts.set(name, parts.get(name).map((g, i) => unwrap(g, lists[i], size)));
}
