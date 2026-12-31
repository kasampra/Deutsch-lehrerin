import { defineConfig } from '@playwright/test';

// Downloads a real speech model, so it runs on its own and not in verify.sh.
export default defineConfig({
  testDir: 'e2e-speech',
  timeout: 10 * 60_000,
  workers: 1,
  reporter: 'list',
});
