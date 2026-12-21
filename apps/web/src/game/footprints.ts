import * as THREE from 'three/webgpu';
import { attribute, length, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { lit, noise, rooms } from '../engine/materials';

const COUNT = 90;

/** Wet prints that the soaked player leaves on the carpet; the oldest ones are reused. */
export class Footprints {
  #mesh: THREE.InstancedMesh;
  #wet: THREE.InstancedBufferAttribute;
  #next = 0;
  #left = false;
  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(0.11, 0.29).rotateX(-Math.PI / 2), m: any = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.#wet = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
    g.setAttribute('wet', this.#wet);
    // Sole and heel with a torn edge.
    const p: any = uv(), sole = smoothstep(0.5, 0.4, length(p.sub(vec2(0.5, 0.66)).mul(vec2(1.05, 1.55)))), heel = smoothstep(0.5, 0.38, length(p.sub(vec2(0.5, 0.17)).mul(vec2(1.35, 3.2))));
    m.colorNode = vec3(0.032, 0.035, 0.04);
    m.opacityNode = sole.max(heel).mul(smoothstep(0.2, 0.55, noise(p.mul(0.4)).g)).mul(attribute('wet', 'float')).mul(0.72);
    this.#mesh = new THREE.InstancedMesh(g, lit(m, rooms.office), COUNT);
    for (let i = 0; i < COUNT; i++) this.#mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = 1;
    scene.add(this.#mesh);
  }
  step(at: THREE.Vector3, yaw: number, wet: number) {
    this.#left = !this.#left;
    const side = this.#left ? -0.09 : 0.09, i = this.#next++ % COUNT;
    this.#mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(yaw + side).setPosition(at.x + Math.cos(yaw) * side, 0.003, at.z - Math.sin(yaw) * side));
    this.#wet.setX(i, Math.min(1, wet * 1.2 + 0.1));
    this.#mesh.instanceMatrix.needsUpdate = true;
    this.#wet.needsUpdate = true;
  }
}
