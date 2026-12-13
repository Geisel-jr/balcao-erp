import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { loginAs, makeProduct, resetDb } from './helpers.js';

let app: App;
let admin: { cookie: string; user: { id: string; roleId: string } };

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb();
  admin = await loginAs(app, 'ADMIN');
});

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
  cookie = admin.cookie,
) => app.inject({ method, url, payload, headers: { cookie } });
const roleId = async (name: string) =>
  (await prisma.role.findUniqueOrThrow({ where: { name } })).id;

describe('usuários', () => {
  it('admin cria usuário que consegue entrar', async () => {
    const res = await call('POST', '/api/users', {
      name: 'Carla Souza',
      email: 'Carla@Loja.dev',
      password: 'senha-da-carla',
      roleId: await roleId('SELLER'),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ email: 'carla@loja.dev', role: { name: 'SELLER' } });
    expect(res.json().passwordHash).toBeUndefined();
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'carla@loja.dev', password: 'senha-da-carla' },
    });
    expect(login.statusCode).toBe(200);
  });

  it('e-mail duplicado → 409', async () => {
    const payload = {
      name: 'Carla',
      email: 'carla@loja.dev',
      password: 'senha-da-carla',
      roleId: await roleId('SELLER'),
    };
    await call('POST', '/api/users', payload);
    expect((await call('POST', '/api/users', payload)).statusCode).toBe(409);
  });

  it('lista sem expor hash de senha', async () => {
    const res = await call('GET', '/api/users');
    expect(res.statusCode).toBe(200);
    expect(res.json().data[0].passwordHash).toBeUndefined();
    expect(res.json().data[0].role.label).toBe('Administrador');
  });

  it('admin não pode desativar a si mesmo', async () => {
    const res = await call('PUT', `/api/users/${admin.user.id}`, {
      name: 'Admin',
      email: 'admin@x.dev',
      roleId: admin.user.roleId,
      active: false,
    });
    expect(res.statusCode).toBe(409);
  });

  it('admin não pode trocar o próprio perfil por um sem gestão de usuários', async () => {
    const res = await call('PUT', `/api/users/${admin.user.id}`, {
      name: 'Admin',
      email: 'admin@x.dev',
      roleId: await roleId('MANAGER'),
      active: true,
    });
    expect(res.statusCode).toBe(409);
  });

  it('redefinir senha de outro usuário', async () => {
    const { user } = await loginAs(app, 'SELLER');
    const res = await call('PUT', `/api/users/${user.id}`, {
      name: user.name,
      email: user.email,
      roleId: await roleId('SELLER'),
      active: true,
      password: 'nova-senha-456',
    });
    expect(res.statusCode).toBe(200);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: user.email, password: 'nova-senha-456' },
    });
    expect(login.statusCode).toBe(200);
  });

  it('gerente não gerencia usuários (403)', async () => {
    const { cookie } = await loginAs(app, 'MANAGER');
    expect((await call('GET', '/api/users', undefined, cookie)).statusCode).toBe(403);
  });
});

describe('perfis e permissões', () => {
  it('lista perfis com permissões e quantidade de usuários', async () => {
    const res = await call('GET', '/api/roles');
    const adminRole = res.json().data.find((r: { name: string }) => r.name === 'ADMIN');
    expect(adminRole).toMatchObject({ label: 'Administrador', userCount: 1 });
    expect(adminRole.permissions).toContain('users:manage');
  });

  it('catálogo de permissões agrupado', async () => {
    const res = await call('GET', '/api/permissions');
    expect(res.json().data).toContainEqual(
      expect.objectContaining({ key: 'sales:cancel', group: 'Vendas' }),
    );
  });

  it('tirar sales:create do Vendedor bloqueia a próxima venda na hora', async () => {
    const seller = await loginAs(app, 'SELLER');
    const p = await makeProduct({ stockQty: 5 });
    const sale = { items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' };
    expect((await call('POST', '/api/sales', sale, seller.cookie)).statusCode).toBe(201);

    const res = await call('PUT', `/api/roles/${await roleId('SELLER')}/permissions`, {
      keys: ['products:read', 'sales:read'],
    });
    expect(res.statusCode).toBe(200);
    expect((await call('POST', '/api/sales', sale, seller.cookie)).statusCode).toBe(403);
  });

  it('permissão desconhecida → 400', async () => {
    const res = await call('PUT', `/api/roles/${await roleId('SELLER')}/permissions`, {
      keys: ['root:all'],
    });
    expect(res.statusCode).toBe(400);
  });

  it('admin não remove a gestão de usuários do próprio perfil', async () => {
    const res = await call('PUT', `/api/roles/${admin.user.roleId}/permissions`, {
      keys: ['reports:read'],
    });
    expect(res.statusCode).toBe(409);
  });

  it('cria perfil personalizado e exclui quando não tem usuários', async () => {
    const created = await call('POST', '/api/roles', {
      name: 'caixa_noturno',
      label: 'Caixa noturno',
      description: 'Só vende',
      keys: ['sales:create', 'sales:read'],
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      name: 'CAIXA_NOTURNO',
      permissions: ['sales:create', 'sales:read'],
    });
    expect((await call('DELETE', `/api/roles/${created.json().id}`)).statusCode).toBe(204);
  });

  it('não exclui perfil com usuários', async () => {
    await loginAs(app, 'SELLER');
    expect((await call('DELETE', `/api/roles/${await roleId('SELLER')}`)).statusCode).toBe(409);
  });
});

describe('auditoria', () => {
  it('venda e login ficam registrados com autor e IP', async () => {
    const seller = await loginAs(app, 'SELLER');
    const p = await makeProduct({ stockQty: 5 });
    const sale = (
      await call(
        'POST',
        '/api/sales',
        { items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'PIX' },
        seller.cookie,
      )
    ).json();

    const res = await call('GET', '/api/audit?entity=sale');
    expect(res.statusCode).toBe(200);
    expect(res.json().data[0]).toMatchObject({
      action: 'sale.create',
      entityId: sale.id,
      user: { id: seller.user.id },
      ip: '127.0.0.1',
    });
  });

  it('login registra auth.login', async () => {
    const res = await call('POST', '/api/users', {
      name: 'Dora',
      email: 'dora@loja.dev',
      password: 'senha-da-dora',
      roleId: await roleId('SELLER'),
    });
    await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'dora@loja.dev', password: 'senha-da-dora' },
    });
    const logs = await call('GET', `/api/audit?action=auth.login&userId=${res.json().id}`);
    expect(logs.json().meta.total).toBe(1);
  });

  it('estoquista não vê auditoria (403)', async () => {
    const { cookie } = await loginAs(app, 'STOCKIST');
    expect((await call('GET', '/api/audit', undefined, cookie)).statusCode).toBe(403);
  });
});
