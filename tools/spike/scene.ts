// The same content for every renderer: office geometry, a lightmap on uv1, an instanced mesh with per-instance data.
import { Builder, STAGES, surface, toWorld } from '../../packages/scene/src/index.ts';
export function content(T: any, makeMaterial: (p: any, lightMap: any) => any) {
  const b = new Builder(), scene = new T.Scene();
  STAGES.office.build(b);
  const size = 1024, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) data.set([150 + (i % 7), 150, 160, 255], i * 4);
  const lightMap = new T.DataTexture(data, size, size); lightMap.channel = 1; lightMap.needsUpdate = true;
  for (const [name, g] of b.merged()) {
    g.setAttribute('uv1', g.attributes.uv);
    const s: any = surface(name), m = makeMaterial({ color: new T.Color(...s.c), roughness: s.rough, metalness: s.metal ?? 0, transparent: Boolean(s.glass), opacity: s.glass ?? 1 }, lightMap);
    const mesh = new T.Mesh(g, m); mesh.castShadow = !s.glass; mesh.receiveShadow = !s.glass; scene.add(mesh);
  }
  const inst = new T.InstancedMesh(new T.SphereGeometry(0.03, 12, 8), makeMaterial({ color: new T.Color(1, 1, 1), roughness: 0.4 }, null), 600), m4 = new T.Matrix4();
  for (let i = 0; i < 600; i++) { inst.setMatrixAt(i, m4.makeTranslation(-3 + (i % 25) * 0.3, 0.9 + Math.floor(i / 25) * 0.07, 4)); inst.setColorAt(i, new T.Color().setHSL(i / 600, 0.5, 0.5)); }
  scene.add(inst);
  const sun = new T.DirectionalLight(0xffdcb0, 5); sun.position.set(18, 7, -13); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 }); scene.add(sun, new T.AmbientLight(0xffffff, 0.3)); scene.background = new T.Color(0.6, 0.7, 0.8);
  const camera = new T.PerspectiveCamera(41.1, 16 / 9, 0.05, 200); camera.position.set(...toWorld([0.25, -7.6, 1.68])); camera.lookAt(...toWorld([3.9, -1, 1]));
  return { scene, camera };
}
