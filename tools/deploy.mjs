// Puts the built game on the static host: creates project and database on the first run, stores the secrets there and
// uploads apps/web/dist. Runs in the workflow "deploy", which provides CLOUDFLARE_API_TOKEN and LLM_API_KEY. The
// account is the one the token belongs to; CLOUDFLARE_ACCOUNT_ID is only needed if the token reaches several.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const { CLOUDFLARE_API_TOKEN: token, LLM_API_KEY: key, GITHUB_OUTPUT: output } = process.env;
const config = JSON.parse(readFileSync('wrangler.json', 'utf8')), { name } = config, [database] = config.d1_databases;

let account = '';
async function api(method, path, body) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts${account}${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (r.status === 404 && method === 'GET') return;
  const answer = await r.json();
  // The errors of the host name the missing permission; they do not repeat the request.
  if (!answer.success) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(answer.errors)}`);
  return answer.result;
}

const accounts = process.env.CLOUDFLARE_ACCOUNT_ID ? [{ id: process.env.CLOUDFLARE_ACCOUNT_ID }] : await api('GET', '');
if (accounts?.length !== 1) throw new Error(`The token reaches ${accounts?.length ?? 0} accounts instead of one: set CLOUDFLARE_ACCOUNT_ID.`);
const [{ id }] = accounts;
console.log(`::add-mask::${id}`);
account = `/${id}`;

const found = (await api('GET', `/d1/database?name=${database.database_name}`)).find((d) => d.name === database.database_name);
database.database_id = (found ?? (await api('POST', '/d1/database', { name: database.database_name, primary_location_hint: 'eeur' }))).uuid;
console.log(found ? 'The database exists.' : 'The database was created.');

const project = (await api('GET', `/pages/projects/${name}`)) ?? (await api('POST', '/pages/projects', { name, production_branch: 'main' }));
const secrets = { LLM_API_KEY: { type: 'secret_text', value: key } };
// A new secret would end all running games, so it is only made once.
if (!project.deployment_configs?.production?.env_vars?.HMAC_SECRET) secrets.HMAC_SECRET = { type: 'secret_text', value: randomBytes(32).toString('hex') };
await api('PATCH', `/pages/projects/${name}`, { deployment_configs: { production: { env_vars: secrets } } });
console.log(`Secrets stored: ${Object.keys(secrets).join(', ')}`);

writeFileSync('wrangler.json', JSON.stringify(config, null, 2));
const { LLM_API_KEY: _, ...env } = process.env;
execFileSync('pnpm', ['exec', 'wrangler', 'pages', 'deploy', '--branch', 'main', '--commit-dirty=true'], { stdio: 'inherit', env: { ...env, CLOUDFLARE_ACCOUNT_ID: id, WRANGLER_SEND_METRICS: 'false' } });

const url = `https://${project.subdomain}`;
for (let i = 0; ; i++) {
  const r = await fetch(`${url}/health`).catch(() => undefined);
  if (r?.ok && (await r.json()).ok) break;
  if (i === 30) throw new Error(`${url} does not answer: ${r?.status}`);
  await new Promise((done) => setTimeout(done, 4000));
}
console.log(`The game is online: ${url}`);
if (output) appendFileSync(output, `url=${url}\n`);
