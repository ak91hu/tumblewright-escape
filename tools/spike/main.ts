const which = new URLSearchParams(location.search).get('r') ?? 'webgl';
const mod = which === 'webgl' ? await import('./webgl.ts') : await import('./webgpu.ts');
const t0 = performance.now();
try {
  const { frame, info, gpuDone } = await mod.start(which);
  const ready = performance.now() - t0;
  // Warm-up, then measure with the GPU queue drained after every frame, so CPU submission alone cannot look fast.
  // The animation frame is awaited outside the timed part: the node renderer advances its frame counter there.
  const tick = () => new Promise((r) => requestAnimationFrame(r));
  for (let i = 0; i < 20; i++) { await tick(); await frame(i); await gpuDone(); }
  const times: number[] = [];
  for (let i = 0; i < 120; i++) { await tick(); const s = performance.now(); await frame(i + 20); await gpuDone(); times.push(performance.now() - s); }
  const sorted = [...times].sort((a, b) => a - b), mean = times.reduce((a, b) => a + b) / times.length;
  if (info().triangles < 100000) throw new Error(`invalid measurement: only ${info().triangles} triangles drawn`);
  (window as any).__result = { which, backend: info().backend, readyMs: Math.round(ready), meanMs: +mean.toFixed(2), medianMs: +sorted[60].toFixed(2), p99Ms: +sorted[118].toFixed(2), calls: info().calls, triangles: info().triangles };
} catch (e) { (window as any).__result = { which, error: String((e as Error).stack ?? e) }; }
