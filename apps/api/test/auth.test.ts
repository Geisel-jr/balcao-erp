import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { requirePermission } from '../src/modules/auth/plugin.js';
import { prisma } from '../src/lib/prisma.js';
import { DEFAULT_PASSWORD, authCookie, createUser, loginAs, resetDb } from './helpers.js';

let app: App;

beforeAll(async () => {
  app = await buildApp();
  app.register(async (scope) => {
    scope.addHook('onRequest', scope.authenticate);
    scope.get('/api/__relatorio', { preValidation: requirePermission('reports:read') }, () => ({
      ok: true,
    }));
  });
  await app.ready();
});
afterAll(() => app.close());
beforeEach(resetDb);

const login = (email: string, password: string, remoteAddress?: string) =>
  app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
    remoteAddress,
  });

describe('login', () => {
  it('credenciais corretas definem cookie httpOnly e devolvem o usuário', async () => {
    await createUser('SELLER', { email: 'ana@loja.dev', name: 'Ana' });
    const res = await login('  ANA@loja.dev ', DEFAULT_PASSWORD);
    expect(res.statusCode).toBe(200);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('balcao_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(res.json().user).toMatchObject({
      name: 'Ana',
      email: 'ana@loja.dev',
      role: { name: 'SELLER' },
    });
  });

  it('registra o último acesso', async () => {
    const u = await createUser('SELLER', { email: 'bia@loja.dev' });
    await login('bia@loja.dev', DEFAULT_PASSWORD);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.lastLoginAt).not.toBeNull();
  });

  it('senha errada → 401 com mensagem genérica', async () => {
    await createUser('SELLER', { email: 'ana@loja.dev' });
    const res = await login('ana@loja.dev', 'errada123');
    expect(res.statusCode).toBe(401);
    expect(res.json().error.message).toBe('E-mail ou senha inválidos.');
  });

  it('e-mail inexistente → mesma resposta da senha errada', async () => {
    const res = await login('ninguem@loja.dev', 'qualquer123');
    expect(res.statusCode).toBe(401);
    expect(res.json().error.message).toBe('E-mail ou senha inválidos.');
  });

  it('usuário desativado não entra', async () => {
    await createUser('SELLER', { email: 'off@loja.dev', active: false });
    const res = await login('off@loja.dev', DEFAULT_PASSWORD);
    expect(res.statusCode).toBe(401);
  });

  it('forjar X-Forwarded-For não escapa do limite de tentativas', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'x@loja.dev', password: 'errada123' },
        remoteAddress: '10.8.8.8',
        headers: { 'x-forwarded-for': `203.0.113.${i}` },
      });
      codes.push(res.statusCode);
    }
    expect(codes[10]).toBe(429);
  });

  it('a 11ª tentativa no mesmo minuto é bloqueada (429)', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 11; i++)
      codes.push((await login('x@loja.dev', 'errada123', '10.9.9.9')).statusCode);
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codes[10]).toBe(429);
  });
});

describe('sessão', () => {
  it('GET /me sem cookie → 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHENTICATED');
  });

  it('GET /me com token inválido → 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: 'balcao_token=abc' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('GET /me devolve as permissões do perfil', async () => {
    const { cookie } = await loginAs(app, 'SELLER');
    const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    expect(res.statusCode).toBe(200);
    const { permissions } = res.json().user;
    expect(permissions).toContain('sales:create');
    expect(permissions).not.toContain('reports:read');
  });

  it('usuário desativado depois do login perde o acesso na hora', async () => {
    const { user, cookie } = await loginAs(app, 'MANAGER');
    await prisma.user.update({ where: { id: user.id }, data: { active: false } });
    const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    expect(res.statusCode).toBe(401);
  });

  it('logout expira o cookie', async () => {
    const { cookie } = await loginAs(app, 'SELLER');
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    expect(res.statusCode).toBe(204);
    expect(String(res.headers['set-cookie'])).toMatch(/balcao_token=;.*Expires=Thu, 01 Jan 1970/);
  });

  it('troca de senha exige a senha atual', async () => {
    const u = await createUser('SELLER', { email: 'troca@loja.dev' });
    const cookie = authCookie(app, u.id);
    const wrong = await app.inject({
      method: 'PUT',
      url: '/api/auth/password',
      headers: { cookie },
      payload: { currentPassword: 'errada123', newPassword: 'nova-senha-123' },
    });
    expect(wrong.statusCode).toBe(400);
    const ok = await app.inject({
      method: 'PUT',
      url: '/api/auth/password',
      headers: { cookie },
      payload: { currentPassword: DEFAULT_PASSWORD, newPassword: 'nova-senha-123' },
    });
    expect(ok.statusCode).toBe(204);
    expect((await login('troca@loja.dev', 'nova-senha-123')).statusCode).toBe(200);
  });
});

describe('RBAC', () => {
  it('perfil sem a permissão recebe 403', async () => {
    const { cookie } = await loginAs(app, 'SELLER');
    const res = await app.inject({ method: 'GET', url: '/api/__relatorio', headers: { cookie } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('perfil com a permissão passa', async () => {
    const { cookie } = await loginAs(app, 'MANAGER');
    const res = await app.inject({ method: 'GET', url: '/api/__relatorio', headers: { cookie } });
    expect(res.statusCode).toBe(200);
  });

  it('perfis padrão seguem a matriz do design', async () => {
    const roles = await prisma.role.findMany({ include: { permissions: true } });
    const keys = Object.fromEntries(
      roles.map((r) => [r.name, r.permissions.map((p) => p.permissionKey).sort()]),
    );
    expect(keys.ADMIN).toContain('users:manage');
    expect(keys.MANAGER).not.toContain('users:manage');
    expect(keys.MANAGER).toContain('sales:read_all');
    expect(keys.SELLER).toEqual(['products:read', 'sales:create', 'sales:read', 'stock:read']);
    expect(keys.STOCKIST).toEqual([
      'products:read',
      'products:write',
      'purchases:create',
      'purchases:read',
      'stock:adjust',
      'stock:read',
    ]);
  });
});
