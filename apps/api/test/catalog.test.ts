import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { loginAs, resetDb } from './helpers.js';

let app: App;
let stockist: string;
let seller: string;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb();
  stockist = (await loginAs(app, 'STOCKIST')).cookie;
  seller = (await loginAs(app, 'SELLER')).cookie;
});

const req = (
  cookie: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
) => app.inject({ method, url, payload, headers: { cookie } });

async function category(name = 'Mercearia') {
  return (await req(stockist, 'POST', '/api/categories', { name })).json();
}

async function product(overrides: Record<string, unknown> = {}) {
  const cat = overrides.categoryId ? null : await category(`Cat ${Math.random()}`);
  return req(stockist, 'POST', '/api/products', {
    sku: 'ARZ-5KG',
    name: 'Arroz Tipo 1 5kg',
    categoryId: cat?.id,
    priceCents: 2899,
    minStock: 5,
    ...overrides,
  });
}

describe('categorias', () => {
  it('estoquista cria e lista com contagem de produtos', async () => {
    const cat = await category('Bebidas');
    await product({ categoryId: cat.id });
    const res = await req(seller, 'GET', '/api/categories');
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual([
      expect.objectContaining({ name: 'Bebidas', productCount: 1 }),
    ]);
  });

  it('nome duplicado → 409', async () => {
    await category('Bebidas');
    const res = await req(stockist, 'POST', '/api/categories', { name: 'Bebidas' });
    expect(res.statusCode).toBe(409);
  });

  it('não exclui categoria com produtos', async () => {
    const cat = await category('Bebidas');
    await product({ categoryId: cat.id });
    const res = await req(stockist, 'DELETE', `/api/categories/${cat.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.message).toMatch(/produtos/);
  });

  it('exclui categoria vazia', async () => {
    const cat = await category('Vazia');
    expect((await req(stockist, 'DELETE', `/api/categories/${cat.id}`)).statusCode).toBe(204);
  });

  it('vendedor não cria categoria (403)', async () => {
    expect((await req(seller, 'POST', '/api/categories', { name: 'X' })).statusCode).toBe(403);
  });
});

describe('fornecedores', () => {
  it('normaliza e valida o CNPJ', async () => {
    const ok = await req(stockist, 'POST', '/api/suppliers', {
      name: 'Distribuidora Sol',
      document: '11.222.333/0001-81',
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().document).toBe('11222333000181');
    const bad = await req(stockist, 'POST', '/api/suppliers', {
      name: 'X',
      document: '11.222.333/0001-82',
    });
    expect(bad.statusCode).toBe(400);
  });

  it('CNPJ duplicado → 409', async () => {
    await req(stockist, 'POST', '/api/suppliers', { name: 'Alfa', document: '11222333000181' });
    const res = await req(stockist, 'POST', '/api/suppliers', {
      name: 'Beta',
      document: '11.222.333/0001-81',
    });
    expect(res.statusCode).toBe(409);
  });

  it('edita e desativa', async () => {
    const s = (await req(stockist, 'POST', '/api/suppliers', { name: 'Alfa' })).json();
    const res = await req(stockist, 'PUT', `/api/suppliers/${s.id}`, {
      name: 'Alfa Ltda',
      active: false,
    });
    expect(res.json()).toMatchObject({ name: 'Alfa Ltda', active: false });
  });
});

describe('produtos', () => {
  it('estoquista cadastra produto (201) com SKU normalizado', async () => {
    const res = await product({ sku: ' arz-5kg ' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      sku: 'ARZ-5KG',
      stockQty: 0,
      costCents: 0,
      priceCents: 2899,
    });
  });

  it('vendedor não cadastra (403)', async () => {
    const cat = await category();
    const res = await req(seller, 'POST', '/api/products', {
      sku: 'X',
      name: 'Xxx',
      categoryId: cat.id,
      priceCents: 100,
    });
    expect(res.statusCode).toBe(403);
  });

  it('SKU duplicado → 409', async () => {
    await product();
    expect((await product()).statusCode).toBe(409);
  });

  it('preço negativo → 400', async () => {
    const res = await product({ priceCents: -1 });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details[0].path).toBe('priceCents');
  });

  it('não aceita saldo nem custo pelo cadastro', async () => {
    const created = (await product()).json();
    const res = await req(stockist, 'PUT', `/api/products/${created.id}`, {
      ...created,
      stockQty: 999,
      costCents: 1,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ stockQty: 0, costCents: 0 });
  });

  it('busca por nome, SKU ou código de barras sem diferenciar maiúsculas', async () => {
    const cat = await category();
    await product({
      categoryId: cat.id,
      sku: 'CAF-500',
      name: 'Café Torrado 500g',
      barcode: '7891234567895',
    });
    await product({ categoryId: cat.id, sku: 'ACU-1KG', name: 'Açúcar Refinado 1kg' });
    const byName = await req(seller, 'GET', '/api/products?search=café');
    expect(byName.json().data.map((p: { sku: string }) => p.sku)).toEqual(['CAF-500']);
    const bySku = await req(seller, 'GET', '/api/products?search=acu-1');
    expect(bySku.json().data.map((p: { sku: string }) => p.sku)).toEqual(['ACU-1KG']);
    const byBarcode = await req(seller, 'GET', '/api/products?search=7891234567895');
    expect(byBarcode.json().data).toHaveLength(1);
    expect(byName.json().meta).toMatchObject({ page: 1, total: 1 });
  });

  it('busca por várias palavras exige todas, em qualquer ordem', async () => {
    const cat = await category();
    await product({ categoryId: cat.id, sku: 'LAT-001', name: 'Leite UHT Integral 1L' });
    await product({ categoryId: cat.id, sku: 'LAT-002', name: 'Leite UHT Desnatado 1L' });
    const res = await req(seller, 'GET', '/api/products?search=leite%20integral');
    expect(res.json().data.map((p: { sku: string }) => p.sku)).toEqual(['LAT-001']);
  });

  it('filtro de estoque baixo compara saldo com o mínimo', async () => {
    const cat = await category();
    const low = (await product({ categoryId: cat.id, sku: 'A', minStock: 5 })).json();
    const ok = (await product({ categoryId: cat.id, sku: 'B', minStock: 0 })).json();
    await prisma.product.update({ where: { id: ok.id }, data: { stockQty: 0 } });
    const res = await req(seller, 'GET', '/api/products?lowStock=true');
    expect(res.json().data.map((p: { id: string }) => p.id)).toEqual([low.id]);
  });

  it('lookup encontra pelo código de barras e ignora inativos', async () => {
    const cat = await category();
    await product({ categoryId: cat.id, sku: 'CAF-500', name: 'Café', barcode: '7891234567895' });
    await product({ categoryId: cat.id, sku: 'OLD', name: 'Velho', active: false });
    const found = await req(seller, 'GET', '/api/products/lookup?code=7891234567895');
    expect(found.json().sku).toBe('CAF-500');
    expect((await req(seller, 'GET', '/api/products/lookup?code=old')).statusCode).toBe(404);
  });

  it('id inexistente → 404', async () => {
    const res = await req(seller, 'GET', '/api/products/0190f5d2-0000-7000-8000-000000000000');
    expect(res.statusCode).toBe(404);
  });
});
