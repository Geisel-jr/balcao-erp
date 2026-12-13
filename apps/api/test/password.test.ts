import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/modules/auth/password.js';

describe('hash de senha (scrypt)', () => {
  it('gera hash diferente do texto e verificável', async () => {
    const hash = await hashPassword('balcao123');
    expect(hash).not.toContain('balcao123');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('balcao123', hash)).toBe(true);
  });

  it('senha errada não confere', async () => {
    const hash = await hashPassword('balcao123');
    expect(await verifyPassword('balcao124', hash)).toBe(false);
  });

  it('mesmo texto gera hashes diferentes (salt aleatório)', async () => {
    expect(await hashPassword('x1234567')).not.toBe(await hashPassword('x1234567'));
  });

  it('hash malformado não confere e não lança', async () => {
    expect(await verifyPassword('qualquer', 'lixo')).toBe(false);
  });
});
