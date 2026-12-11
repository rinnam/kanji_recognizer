import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(process.cwd(), '..');
const SCHEMA_PATH = resolve(REPO_ROOT, 'docs/database/schema.sql');
const ENV_EXAMPLE_PATH = resolve(process.cwd(), '.env.example');

/**
 * Guard suite bảo vệ an toàn CSDL & schema (chạy qua `npm run test:guard`).
 * Thuần tĩnh / không cần kết nối Postgres trực tiếp nên luôn chạy xanh trên clone sạch & CI.
 */
describe('database-safety guard', () => {
  const schemaSql = readFileSync(SCHEMA_PATH, 'utf8');

  it('mọi câu lệnh CREATE TABLE trong docs/database/schema.sql đều idempotent (IF NOT EXISTS)', () => {
    const createTableLines = schemaSql
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^CREATE TABLE\b/i.test(line));

    expect(createTableLines.length).toBeGreaterThanOrEqual(24);
    for (const line of createTableLines) {
      expect(line).toMatch(/^CREATE TABLE IF NOT EXISTS\s+/i);
    }
  });

  it('các bảng đồng bộ lõi (folders, vocabularies) bắt buộc có updated_at (LWW) và deleted_at (tombstone)', () => {
    const extractTableBlock = (tableName: string): string => {
      const pattern = new RegExp(
        `CREATE TABLE IF NOT EXISTS\\s+${tableName}\\s*\\([\\s\\S]*?\\);`,
        'i',
      );
      const match = schemaSql.match(pattern);
      return match?.[0] ?? '';
    };

    for (const table of ['folders', 'vocabularies']) {
      const block = extractTableBlock(table);
      expect(block, `Thiếu định nghĩa bảng ${table}`).not.toBe('');
      expect(block).toMatch(/\bupdated_at\b/i);
      expect(block).toMatch(/\bdeleted_at\b/i);
    }
  });

  it('backend/.env.example không chứa secret thật (API key hoặc mật khẩu production)', () => {
    const envExample = readFileSync(ENV_EXAMPLE_PATH, 'utf8');
    expect(envExample).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
    expect(envExample).not.toMatch(/sk-[0-9A-Za-z]{20,}/);
    expect(envExample).not.toMatch(/neon\.tech/i);
    expect(envExample).toContain('DATABASE_URL=');
    expect(envExample).toContain('LOCAL_OWNER_ID=');
  });

  it('môi trường test không bao giờ dùng trùng TEST_DATABASE_URL với DATABASE_URL khi chạy test', () => {
    const dbUrl = process.env.DATABASE_URL?.trim();
    const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
    expect(dbUrl).toBeTruthy();
    if (testDbUrl && dbUrl) {
      expect(testDbUrl).not.toBe(dbUrl);
    }
  });
});
