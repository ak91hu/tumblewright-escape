import files from './baked.gen.json';

/** Address of a released asset; the name carries a hash of its content (see tools/assets/fetch.mjs). */
export function bakedUrl(name: string): string {
  const hashed = (files as Record<string, string>)[name];
  if (!hashed) throw new Error(`Asset "${name}" is missing. Run "pnpm assets".`);
  return `/baked/${hashed}`;
}

/** The people are missing where the key to their files is. */
export const hasBaked = (name: string) => name in files;

/** 16-bit numbers that were stored as all high bytes, then all low bytes, deflated (tools/assets/pack.mjs). */
export async function unpack(name: string): Promise<Uint16Array> {
  const response = await fetch(bakedUrl(name));
  if (!response.ok) throw new Error(`"${name}" is missing`);
  const bytes = new Uint8Array(await new Response(response.body!.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), count = bytes.length / 2;
  return Uint16Array.from({ length: count }, (_, i) => (bytes[i] << 8) | bytes[count + i]);
}
