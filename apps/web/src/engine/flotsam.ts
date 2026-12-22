import * as THREE from 'three/webgpu';
import { buildDebris, Builder, type Float } from '@tumblewright/scene';
import { material, near, type Place } from './materials';
import { prepare } from './parts';

interface Chunk { mesh: THREE.Mesh; from: number; position: Float32Array; normal: Float32Array }

/** Many small things that drift and come to rest, drawn with one mesh for each of their materials. */
export class Flotsam {
  group = new THREE.Group();
  #chunks: Chunk[][] = [];
  #normal = new THREE.Matrix3();

  constructor(kinds: readonly Float[], place: Place) {
    const lists = new Map<string, { item: number; geometry: THREE.BufferGeometry }[]>();
    for (const [item, kind] of kinds.entries()) {
      const b = new Builder(item + 1);
      b.lean = !near;
      buildDebris(b, kind);
      this.#chunks.push([]);
      for (const [name, parts] of b.parts) for (const geometry of parts) if (near || !geometry.userData.trim) (lists.get(name) ?? lists.set(name, []).get(name)!).push({ item, geometry });
    }
    for (const [name, list] of lists) {
      const count = list.reduce((n, l) => n + l.geometry.attributes.position.count, 0), g = new THREE.BufferGeometry(), uv = new Float32Array(count * 2), index: number[] = [];
      const m = material(name as Parameters<typeof material>[0], place), mesh = prepare(new THREE.Mesh(g, m), name, m);
      let from = 0;
      for (const { item, geometry: { attributes: a, index: i } } of list) {
        uv.set(a.uv.array, from * 2);
        for (let k = 0; k < i!.count; k++) index.push(i!.getX(k) + from);
        this.#chunks[item].push({ mesh, from: from * 3, position: a.position.array as Float32Array, normal: a.normal.array as Float32Array });
        from += a.position.count;
      }
      for (const key of ['position', 'normal']) g.setAttribute(key, new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(index);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  /** Moves one thing; without a matrix it is gone. */
  place(item: number, matrix?: THREE.Matrix4) {
    for (const { mesh, from, position, normal } of this.#chunks[item]) {
      const { position: p, normal: n } = mesh.geometry.attributes;
      if (!matrix) (p.array as Float32Array).fill(0, from, from + position.length);
      else {
        const e = matrix.elements, f = this.#normal.setFromMatrix4(matrix).elements, out = p.array as Float32Array, to = n.array as Float32Array;
        for (let k = 0; k < position.length; k += 3) {
          const x = position[k], y = position[k + 1], z = position[k + 2], u = normal[k], v = normal[k + 1], w = normal[k + 2];
          for (let c = 0; c < 3; c++) { out[from + k + c] = e[c] * x + e[4 + c] * y + e[8 + c] * z + e[12 + c]; to[from + k + c] = f[c] * u + f[3 + c] * v + f[6 + c] * w; }
        }
        n.needsUpdate = true;
      }
      p.needsUpdate = true;
    }
  }
}
