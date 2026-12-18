import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

// The suite runs against the fake backend (no models, canned answers, chats in a temp folder).
// Two servers: one open, one with APP_PASSWORD set to test the login flow.
const root = path.resolve(import.meta.dirname, '../..');
const venvPython = path.join(
  root,
  process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python',
);
const python = existsSync(venvPython) ? venvPython : 'python';
const server = (port: number, env: Record<string, string> = {}) => ({
  command: `"${python}" app/server.py --no-browser --port ${port}`,
  cwd: root,
  url: `http://localhost:${port}/api/status`,
  reuseExistingServer: true,
  timeout: 60_000,
  env: { SEVA_FAKE_BACKEND: '1', TUNNEL: 'none', MOBILE_ACCESS: '0', ...env },
});

export const OPEN_PORT = 8510;
export const LOCKED_PORT = 8512;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1, // the server writes one answer at a time
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${OPEN_PORT}`,
    channel: 'msedge', // the Edge that ships with Windows: no browser download needed
    viewport: { width: 1536, height: 864 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [
    server(OPEN_PORT),
    server(LOCKED_PORT, { APP_PASSWORD: 'open-sesame', APP_SECRET: 'e2e-secret-e2e-secret' }),
  ],
});
