import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
  verifyTokenWithPortal,
  type AuthUser,
} from '../../src/services/auth.service.js';

/**
 * Unit test thuần cho mật mã scrypt & JWT HS256 (không phụ thuộc DB).
 */
describe('auth.service crypto & JWT', () => {
  const sampleUser: AuthUser = {
    id: 'user-123',
    email: 'learner@vku.udn.vn',
    displayName: 'Kanji Learner',
    role: 'user',
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hashPassword sinh salt ngẫu nhiên khác nhau cho cùng mật khẩu và verifyPassword xác thực đúng', () => {
    const hashA = hashPassword('StrongPass!2026');
    const hashB = hashPassword('StrongPass!2026');

    expect(hashA).not.toBe(hashB);
    expect(hashA.split(':')).toHaveLength(2);
    expect(verifyPassword('StrongPass!2026', hashA)).toBe(true);
    expect(verifyPassword('StrongPass!2026', hashB)).toBe(true);
    expect(verifyPassword('WrongPass!2026', hashA)).toBe(false);
  });

  it('verifyPassword trả false an toàn với storedHash rỗng, null hoặc sai định dạng', () => {
    expect(verifyPassword('secret', null)).toBe(false);
    expect(verifyPassword('secret', '')).toBe(false);
    expect(verifyPassword('secret', 'no-colon-separator')).toBe(false);
    expect(verifyPassword('secret', 'abc:deadbeef')).toBe(false);
  });

  it('signToken & verifyTokenWithPortal bảo toàn claims và phân tách cổng user vs admin', () => {
    const userToken = signToken(sampleUser, 'user');
    const verifiedUser = verifyTokenWithPortal(userToken);
    expect(verifiedUser).toEqual({ portal: 'user', user: sampleUser });
    expect(verifyToken(userToken)).toEqual(sampleUser);

    const adminUser: AuthUser = { ...sampleUser, id: 'admin-1', role: 'admin' };
    const adminToken = signToken(adminUser, 'admin');
    const verifiedAdmin = verifyTokenWithPortal(adminToken);
    expect(verifiedAdmin).toEqual({ portal: 'admin', user: adminUser });
  });

  it('verifyTokenWithPortal từ chối token bị sửa payload, sai chữ ký hoặc sai cấu trúc', () => {
    const token = signToken(sampleUser, 'user');
    const [header, payload, sig] = token.split('.');
    expect(header && payload && sig).toBeTruthy();

    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: sampleUser.id,
        email: sampleUser.email,
        role: 'admin',
        portal: 'admin',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
      'utf8',
    ).toString('base64url');

    expect(verifyTokenWithPortal(`${header}.${forgedPayload}.${sig}`)).toBeNull();
    expect(verifyTokenWithPortal(`${header}.${payload}.${sig}tamper`)).toBeNull();
    expect(verifyTokenWithPortal('not.a.valid.jwt.token')).toBeNull();
    expect(verifyTokenWithPortal('')).toBeNull();
  });

  it('verifyTokenWithPortal từ chối token đã hết hạn (quá TTL 7 ngày)', () => {
    vi.useFakeTimers();
    const start = new Date('2026-12-01T00:00:00.000Z');
    vi.setSystemTime(start);

    const token = signToken(sampleUser, 'user');
    expect(verifyTokenWithPortal(token)?.user.id).toBe(sampleUser.id);

    // Advance 7 days + 10 seconds
    vi.setSystemTime(new Date(start.getTime() + (7 * 24 * 3600 + 10) * 1000));
    expect(verifyTokenWithPortal(token)).toBeNull();
  });
});
