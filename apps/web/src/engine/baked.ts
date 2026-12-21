import files from './baked.gen.json';

/** Address of a released asset; the name carries a hash of its content (see tools/assets/fetch.mjs). */
export function bakedUrl(name: string): string {
  const hashed = (files as Record<string, string>)[name];
  if (!hashed) throw new Error(`Asset "${name}" is missing. Run "pnpm assets".`);
  return `/baked/${hashed}`;
}
