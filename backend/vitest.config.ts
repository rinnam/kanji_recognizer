import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Load backend/.env so integration tests see TEST_DATABASE_URL (vitest does not read .env on its own).
// This is why PostgreSQL integration was previously "blocked / not run".
const envFile = resolve(process.cwd(), '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Safe test-only defaults so pure unit & guard tests pass on a clean clone without backend/.env.
process.env.NODE_ENV ||= 'test';
process.env.DATABASE_URL ||= 'postgresql://test:test@127.0.0.1:5432/kanji_nest_test';
process.env.LOCAL_OWNER_ID ||= '00000000-0000-4000-8000-000000000000';

export default defineConfig({
  test: {
    environment: 'node',
    exclude: ['dist/**', 'node_modules/**'],
    coverage: { reporter: ['text', 'json-summary'] }
  }
});
