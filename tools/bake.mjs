// Bakes indirect light into a grid of probes per stage (first-order spherical harmonics, half floats).
// Usage: node tools/bake.mjs [stage] [rays=512]
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, rng, skyRadiance, STAGES, surface } from '../packages/scene/src/index.ts';

const OUT = new URL('../assets-cache/', import.meta.url);

// Every pass traces one bounce and reads the light of further bounces from the previous pass. All probes use the same
// directions, so the remaining error is smooth instead of blotchy.
const PASSES = [0.25, 0.25, 0.25, 1];

if (isMainThread) {
  const names = process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : Object.keys(STAGES);
  const rays = Number(process.argv[3] ?? 512);
  mkdirSync(OUT, { recursive: true });
  for (const name of names) {
    const { res } = STAGES[name].volume, count = res[0] * res[1] * res[2], t = Date.now();
    // 3 colours x (xyz, dc), then validity.
    const previous = new Float32Array(new SharedArrayBuffer(count * 13 * 4)), next = new Float32Array(new SharedArrayBuffer(count * 13 * 4));
    const n = Math.max(1, availableParallelism() - 1);
    const workers = Array.from({ length: n }, (_, offset) => new Worker(new URL(import.meta.url), { workerData: { name, offset, step: n, previous, next } }));
    for (const w of workers) w.on('error', (e) => { throw e; });
    for (const share of PASSES) {
      await Promise.all(workers.map((w) => new Promise((resolve) => { w.once('message', resolve); w.postMessage(Math.round(rays * share)); })));
      fillInvalid(next, res);
      previous.set(next);
    }
    await Promise.all(workers.map((w) => w.terminate()));
    smooth(previous, res);
    writeFileSync(new URL(`${name}.probes.bin`, OUT), Buffer.from(encode(previous, count).buffer));
    console.log(`${name}: ${count} probes, ${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
} else bakeSlice(workerData);

/** Probes inside walls take the average of their valid neighbours. */
function fillInvalid(data, [rx, ry, rz]) {
  const at = (x, y, z) => x + rx * (y + ry * z);
  for (let pass = 0; pass < 6; pass++) {
    const fixed = [];
    for (let z = 0; z < rz; z++) for (let y = 0; y < ry; y++) for (let x = 0; x < rx; x++) {
      const i = at(x, y, z);
      if (data[i * 13 + 12]) continue;
      const sum = new Float32Array(13);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const [a, b, c] = [x + dx, y + dy, z + dz];
        if (a < 0 || b < 0 || c < 0 || a >= rx || b >= ry || c >= rz) continue;
        const j = at(a, b, c) * 13;
        if (data[j + 12]) for (let k = 0; k < 13; k++) sum[k] += data[j + k];
      }
      if (sum[12]) fixed.push([i, sum.map((v) => v / sum[12])]);
    }
    for (const [i, v] of fixed) data.set(v, i * 13);
  }
}

/** Light blur along the grid (1-4-1), which removes the last sampling error. */
function smooth(data, [rx, ry, rz]) {
  for (const [stride, size] of [[1, rx], [rx, ry], [rx * ry, rz]]) {
    const copy = data.slice();
    for (let i = 0; i < rx * ry * rz; i++) {
      const q = Math.floor(i / stride) % size, a = q ? i - stride : i, b = q < size - 1 ? i + stride : i;
      for (let k = 0; k < 13; k++) data[i * 13 + k] = (copy[a * 13 + k] + 4 * copy[i * 13 + k] + copy[b * 13 + k]) / 6;
    }
  }
}

/** Three RGBA volumes of half floats. */
function encode(data, count) {
  const out = new Uint16Array(count * 12);
  for (let c = 0; c < 3; c++) for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++)
    out[(c * count + i) * 4 + k] = THREE.DataUtils.toHalfFloat(data[i * 13 + c * 4 + k]);
  return out;
}

function bakeSlice({ name, offset, step, previous, next }) {
  const stage = STAGES[name], b = new Builder();
  b.baking = true;
  stage.build(b);
  const geometries = [], materials = [], triangleMaterial = [];
  const collect = (builder) => {
    for (const [material, g] of builder.merged()) {
      const s = surface(material);
      if (s.glass) continue;
      const c = s.c.map((v, i) => Math.min(0.85, (v + (s.c2?.[i] ?? v)) / 2));
      const color = g.attributes.color;
      const power = s.bakePower ?? s.emitPower ?? 0;
      materials.push({ c: s.metal > 0.8 ? c.map((v) => v * 0.6) : color ? [0.16, 0.21, 0.06] : c, e: (s.emit ?? [0, 0, 0]).map((v) => v * power), leaf: Boolean(s.leaf) });
      for (let i = 0; i < g.index.count / 3; i++) triangleMaterial.push(materials.length - 1);
      const p = new THREE.BufferGeometry().setAttribute('position', g.attributes.position);
      p.setIndex(g.index);
      geometries.push(p);
    }
  };
  collect(b);
  for (const more of [stage.outside, stage.around]) if (more) { const o = new Builder(); more(o); collect(o); }
  const bvh = new MeshBVH(mergeGeometries(geometries), { indirect: true });

  // Tracing runs in three.js axes; the sky works in Blender axes.
  const random = rng(1000 + offset), ray = new THREE.Ray(), n = new THREE.Vector3(), sunDir = new THREE.Vector3();
  if (stage.sun) sunDir.set(-stage.sun.dir[0], -stage.sun.dir[2], stage.sun.dir[1]).normalize();
  const hit = (origin, dir, far) => {
    ray.origin.copy(origin); ray.direction.copy(dir);
    for (let k = 0; k < 24; k++) {
      const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, far);
      if (!h) return null;
      const m = materials[triangleMaterial[h.faceIndex]];
      if (!m.leaf || random() < 0.5) return { h, m };
      ray.origin.copy(h.point).addScaledVector(dir, 0.001);
    }
    return null;
  };
  const origin = new THREE.Vector3(), dir = new THREE.Vector3(), shadow = new THREE.Vector3();
  const { min, max, res } = stage.volume, [rx, ry, rz] = res;

  // Irradiance at a surface point, from the previous pass. Outside the volume: a plain sky estimate.
  const sample = new Float32Array(13), E = [0, 0, 0];
  const openSky = stage.sun?.storm ? [0.14, 0.145, 0.16] : stage.sun ? [0, 1, 2].map((c) => Math.PI * stage.sun.sky * [0.42, 0.52, 0.72][c]) : [0, 0, 0];
  const irradiance = (p, normal) => {
    const b = [p.x + normal.x * 0.12, -p.z - normal.z * 0.12, p.y + normal.y * 0.12], nb = [normal.x, -normal.z, normal.y];
    if (b.some((v, k) => v < min[k] - 0.4 || v > max[k] + 0.4)) { for (let c = 0; c < 3; c++) E[c] = openSky[c] * (0.55 + 0.45 * nb[2]); return; }
    const g = b.map((v, k) => Math.min(res[k] - 1, Math.max(0, ((v - min[k]) / (max[k] - min[k])) * res[k] - 0.5)));
    sample.fill(0);
    for (let corner = 0; corner < 8; corner++) {
      let w = 1;
      const q = g.map((v, k) => { const f = Math.floor(v), t = v - f, up = (corner >> k) & 1; w *= up ? t : 1 - t; return Math.min(res[k] - 1, f + up); });
      if (w > 0) { const j = (q[0] + rx * (q[1] + ry * q[2])) * 13; for (let k = 0; k < 13; k++) sample[k] += previous[j + k] * w; }
    }
    for (let c = 0; c < 3; c++) {
      const [x, y, z, dc] = sample.subarray(c * 4, c * 4 + 4), len = Math.hypot(x, y, z) / 2 + 1e-6;
      if (dc < 1e-6) { E[c] = 0; continue; }
      const r = Math.min(len / dc, 0.95), u = 0.5 + (0.25 * (x * nb[0] + y * nb[1] + z * nb[2])) / len, a = (1 - r) / (1 + r), e = 1 + 2 * r;
      E[c] = dc * (a + (1 - a) * (e + 1) * Math.max(u, 1e-4) ** e);
    }
  };

  parentPort.on('message', (rays) => {
    for (let i = offset; i < rx * ry * rz; i += step) {
      const x = i % rx, y = Math.floor(i / rx) % ry, z = Math.floor(i / rx / ry);
      const p = [x, y, z].map((v, k) => min[k] + ((v + 0.5) / res[k]) * (max[k] - min[k])), values = new Float32Array(13);
      let inside = 0;
      for (let r = 0; r < rays; r++) {
        const u = 1 - (2 * r + 1) / rays, a = r * 2.399963, s = Math.sqrt(1 - u * u);
        dir.set(s * Math.cos(a), u, s * Math.sin(a));
        origin.set(p[0], p[2], -p[1]);
        const light = [0, 0, 0], result = hit(origin, dir, Infinity);
        if (!result) {
          const sky = stage.sun ? skyRadiance([dir.x, -dir.z, dir.y], stage.sun) : [0, 0, 0];
          for (let c = 0; c < 3; c++) light[c] = Math.min(5, sky[c]) * 0.9;
        } else {
          const { h, m } = result;
          n.copy(h.face.normal);
          const back = n.dot(dir) > 0;
          if (back && h.distance < 0.4 && !m.leaf) inside++;
          if (back) n.negate(); else for (let c = 0; c < 3; c++) light[c] = m.e[c];
          irradiance(h.point, n);
          if (stage.sun) {
            const cos = n.dot(sunDir);
            if (cos > 0 && !hit(shadow.copy(h.point).addScaledVector(n, 0.002), sunDir, Infinity))
              for (let c = 0; c < 3; c++) E[c] += cos * stage.sun.energy * stage.sun.color[c] * 0.85;
          }
          for (let c = 0; c < 3; c++) light[c] += (m.c[c] / Math.PI) * E[c];
        }
        for (let c = 0; c < 3; c++) {
          const l = light[c] / rays;
          values[c * 4] += 2 * Math.PI * l * dir.x; values[c * 4 + 1] -= 2 * Math.PI * l * dir.z; values[c * 4 + 2] += 2 * Math.PI * l * dir.y;
          values[c * 4 + 3] += Math.PI * l;
        }
      }
      values[12] = inside < rays * 0.2 ? 1 : 0;
      next.set(values, i * 13);
    }
    parentPort.postMessage('done');
  });
}
