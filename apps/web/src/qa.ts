import type { WebGPURenderer } from 'three/webgpu';

/**
 * Switches for the photo tool and the browser tests. `?webgl=1` is available everywhere, because it only picks the
 * fallback renderer; the photo mode exists in development and test builds only.
 */
const query = new URLSearchParams(location.search), allowed = import.meta.env.DEV || __TEST_BUILD__;
const times: number[] = [];
export const qa = {
  on: allowed && query.get('qa') === '1',
  shot: allowed ? query.get('shot') : null,
  webgl: query.get('webgl') === '1',
  /** Lets the dynamic resolution work in photo mode, to measure what a player gets. */
  pace: allowed && query.get('pace') === '1',
  /** Changes single values of a preset for a measurement: `?set=samples:1,shadow:1024`. */
  override: Object.fromEntries((allowed ? query.get('set') ?? '' : '').split(',').filter(Boolean).map((x) => x.split(':')).map(([k, v]) => [k, Number(v)])) as Record<string, number>,
  scale: 0,
  /** Metres that a photo camera moves sideways in every frame, for sequences. */
  drift: 0,
  moved: 0,
  stats: { calls: 0, triangles: 0, backend: '' },
  /** Frame times since the last reset, for tools/qa/shots.mjs. */
  times,
  /** Marks a step of the start; tools/qa/start.mjs prints them. */
  mark(name: string) { if (allowed) performance.mark(`tw:${name}`); },
  frame(renderer: WebGPURenderer, dt: number) {
    if (!allowed) return;
    times.push(dt * 1000);
    if (times.length > 600) times.shift();
    const { render } = renderer.info as unknown as { render: { drawCalls: number; triangles: number } };
    Object.assign(qa.stats, { calls: render.drawCalls, triangles: render.triangles, backend: (renderer.backend as unknown as { isWebGLBackend?: boolean }).isWebGLBackend ? 'webgl2' : 'webgpu' });
  },
};
if (allowed) Object.assign(window, { __qa: qa });
