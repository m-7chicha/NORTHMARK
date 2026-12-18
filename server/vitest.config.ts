import { defineConfig } from 'vitest/config';

process.loadEnvFile('../.env');
const toTestDb = (url: string) => url.replace(/\/[^/?]+(\?.*)?$/, '/sgi_test$1');

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: toTestDb(process.env.DATABASE_URL!),
      DATABASE_ADMIN_URL: toTestDb(process.env.DATABASE_ADMIN_URL!),
      STORAGE_DIR: '../var/test-storage',
      AI_PROVIDER: 'none',
      ANTHROPIC_API_KEY: '',
      BRAVE_SEARCH_API_KEY: '',
    },
    globalSetup: './test/global-setup.ts',
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
