// Keeps the answers of the game out of the public repository: prompts, hints, secrets, solutions and the checks that play
// them. They live in packages/vault/src, which git ignores; git holds them only as the encrypted packages/vault/vault.bin.
// The key is VAULT_KEY in the environment or the file .vault-key. Without it the harmless texts of packages/vault/sample
// take their place, so that everybody can build and run the game.
// Usage: node tools/vault.mjs open [--force] | seal | check | key | lock <folder...> > file | unlock <file> <folder>
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url)), at = (p) => join(root, p), SRC = at('packages/vault/src'), BIN = at('packages/vault/vault.bin'), MARK = join(SRC, '.sample'), KEY = at('.vault-key');
const [command = 'open', ...rest] = process.argv.slice(2);
const key = () => {
  const text = (process.env.VAULT_KEY || (existsSync(KEY) ? readFileSync(KEY, 'utf8') : '')).trim();
  if (!text) return undefined;
  if (!/^[0-9a-f]{64}$/.test(text)) throw new Error('VAULT_KEY has to be 64 hexadecimal digits.');
  return Buffer.from(text, 'hex');
};
const needKey = () => key() ?? (() => { throw new Error('VAULT_KEY is missing.'); })();
/** The same content gives the same file, so an unchanged vault leaves no trace in git. */
function encrypt(data, k) {
  const iv = createHmac('sha256', k).update(data).digest().subarray(0, 12), c = createCipheriv('aes-256-gcm', k, iv), body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function decrypt(data, k) {
  const d = createDecipheriv('aes-256-gcm', k, data.subarray(0, 12)).setAuthTag(data.subarray(12, 28));
  return Buffer.concat([d.update(data.subarray(28)), d.final()]);
}
const list = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== '.sample').map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const collect = () => JSON.stringify(Object.fromEntries(list(SRC).map((f) => [f, readFileSync(join(SRC, f), 'utf8').replace(/\r\n/g, '\n')])));
const pack = (text, k) => encrypt(gzipSync(text, { level: 9 }), k), unpack = (k) => gunzipSync(decrypt(readFileSync(BIN), k)).toString();

if (command === 'open') {
  const k = existsSync(BIN) ? key() : undefined, sample = existsSync(MARK);
  // What somebody has written here is never overwritten by accident.
  if (existsSync(SRC) && !(sample && k) && !rest.includes('--force')) console.log(`The vault is open${sample ? ' with the sample texts' : ''}.`);
  else {
    rmSync(SRC, { recursive: true, force: true });
    if (k) for (const [f, text] of Object.entries(JSON.parse(unpack(k)))) { mkdirSync(dirname(join(SRC, f)), { recursive: true }); writeFileSync(join(SRC, f), text); }
    else { cpSync(at('packages/vault/sample'), SRC, { recursive: true }); writeFileSync(MARK, ''); }
    console.log(k ? 'The vault is open.' : 'VAULT_KEY is missing: the game uses the sample texts.');
  }
} else if (command === 'seal') {
  if (existsSync(MARK)) throw new Error('The sample texts are not sealed.');
  writeFileSync(BIN, pack(collect(), needKey()));
  console.log(`${list(SRC).length} files sealed`);
} else if (command === 'check') {
  const k = key();
  if (!k) console.log('VAULT_KEY is missing: nothing to compare.');
  else if (unpack(k) !== collect()) { console.error('packages/vault/vault.bin is older than packages/vault/src. Run "pnpm vault seal".'); process.exit(1); } else console.log('The sealed vault is up to date.');
} else if (command === 'key') {
  if (existsSync(KEY)) throw new Error('.vault-key exists already.');
  writeFileSync(KEY, `${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
  console.log('A new key is in .vault-key.');
} else if (command === 'lock') process.stdout.write(pack(JSON.stringify(Object.fromEntries(rest.flatMap((dir) => (existsSync(dir) ? list(dir).map((f) => [f, readFileSync(join(dir, f)).toString('base64')]) : [])))), needKey()));
else if (command === 'unlock') {
  const [file, dir] = rest;
  for (const [f, data] of Object.entries(JSON.parse(gunzipSync(decrypt(readFileSync(file), needKey())).toString()))) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), Buffer.from(data, 'base64')); }
} else throw new Error(`Unknown command: ${command}`);
