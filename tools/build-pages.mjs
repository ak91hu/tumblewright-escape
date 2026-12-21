// Builds the game for the static host: the pages, with the API as the one function next to them.
// `--test` keeps the rule-based opponent and the hooks of the browser tests.
import { execSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';

const test = process.argv.includes('--test'), run = (command) => execSync(command, { stdio: 'inherit' });
run(`pnpm --filter @tumblewright/api build${test ? ' --test' : ''}`);
run(`pnpm --filter @tumblewright/web build${test ? ' --mode e2e' : ''}`);
copyFileSync('apps/api/dist/pages.js', 'apps/web/dist/_worker.js');
