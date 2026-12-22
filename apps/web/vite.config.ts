import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const { version } = JSON.parse(readFileSync(page('./package.json'), 'utf8')) as { version: string };

export default defineConfig(({ command, mode }) => ({
  plugins: [react()],
  appType: 'mpa' as const,
  // The photo mode and the hooks of the browser tests exist in development and with `--mode e2e` only.
  define: { __TEST_BUILD__: JSON.stringify(command === 'serve' || mode === 'e2e'), __VERSION__: JSON.stringify(version) },
  server: { port: 5173, proxy: { '/v1': 'http://127.0.0.1:8787' } },
  build: {
    target: 'es2022',
    manifest: true,
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      input: {
        game: page('./index.html'),
        workstation: page('./prompt-injection/index.html'),
        helpdesk: page('./prompt-injection/helpdesk/index.html'),
        email: page('./prompt-injection/email/index.html'),
        robot: page('./robot/index.html'),
        sorting: page('./sorting/index.html'),
        briefing: page('./briefing/index.html'),
        dispatch: page('./dispatch/index.html'),
        studio: page('./studio/index.html'),
      },
    },
  },
}));
