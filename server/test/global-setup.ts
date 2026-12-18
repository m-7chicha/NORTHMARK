import pg from 'pg';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { migrate } from '../src/db/migrate.js';

/** Fresh, fully migrated test database for every run. */
export default async function setup() {
  process.loadEnvFile('../.env');
  const admin = process.env.DATABASE_ADMIN_URL!;
  const c = new pg.Client({ connectionString: admin });
  await c.connect();
  await c.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'sgi_test' AND pid <> pg_backend_pid()`);
  await c.query('DROP DATABASE IF EXISTS sgi_test');
  await c.query('CREATE DATABASE sgi_test');
  await c.end();
  await migrate(admin.replace(/\/[^/?]+(\?.*)?$/, '/sgi_test$1'), process.env.APP_DB_PASSWORD);
  rmSync(resolve('../var/test-storage'), { recursive: true, force: true });
}
