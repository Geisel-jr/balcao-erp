import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { ledgerSum, loginAs, makeProduct, resetDb } from './helpers.js';

let app: App;
let stockist: string;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb();
  stockist = (await loginAs(app, 'STOCKIST')).cookie;
});

const adjust = (cookie: string, payload: object) =>
  app.inject({ method: 'POST', url: '/api/stock/adjustments', payload, headers: { cookie } });

describe('ajustes de estoque', () => {
  it('saída maior que o saldo → 409 INSUFFICIENT_STOCK e nada é gravado', async () => {
    const p = await makeProduct({ stockQty: 3, costCents: 500 });
    const before = await prisma.stockMovement.count();
    const res = await adjust(stockist, {
      productId: p.id,
      type: 'ADJUSTMENT_OUT',
      quantity: 4,
      note: 'contagem',
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: [{ productId: p.id, available: 3, requested: 4 }],
    });
    expect(await prisma.stockMovement.count()).toBe(before);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty).toBe(3);
  });

  it('saldo do produto sempre igual à soma do livro-razão', async () => {
    const p = await makeProduct({ stockQty: 10, costCents: 500 });
    await adjust(stockist, {
      productId: p.id,
      type: 'ADJUSTMENT_OUT',
      quantity: 3,
      note: 'contagem',
    });
    await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: 2, note: 'vencido' });
    const last = await adjust(stockist, {
      productId: p.id,
      type: 'ADJUSTMENT_IN',
      quantity: 5,
      note: 'achado',
    });
    expect(last.statusCode).toBe(201);
    expect(last.json()).toMatchObject({ type: 'ADJUSTMENT_IN', quantity: 5, balanceAfter: 10 });
    const product = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
    expect(product.stockQty).toBe(10);
    expect(await ledgerSum(p.id)).toBe(10);
  });

  it('saídas gravam quantidade negativa', async () => {
    const p = await makeProduct({ stockQty: 10, costCents: 500 });
    const res = await adjust(stockist, {
      productId: p.id,
      type: 'LOSS',
      quantity: 2,
      note: 'quebrado',
    });
    expect(res.json()).toMatchObject({ quantity: -2, balanceAfter: 8, unitCostCents: 500 });
  });

  it('entrada com custo recalcula o custo médio; perda não altera o custo', async () => {
    const p = await makeProduct({ stockQty: 10, costCents: 500 });
    await adjust(stockist, {
      productId: p.id,
      type: 'ADJUSTMENT_IN',
      quantity: 10,
      unitCostCents: 700,
      note: 'bonificação',
    });
    await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: 5, note: 'vencido' });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).costCents).toBe(600);
  });

  it('justificativa curta → 400', async () => {
    const p = await makeProduct({ stockQty: 1 });
    const res = await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: 1, note: 'x' });
    expect(res.statusCode).toBe(400);
  });

  it('quantidade zero ou negativa → 400', async () => {
    const p = await makeProduct({ stockQty: 1 });
    expect(
      (await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: 0, note: 'abc' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: -1, note: 'abc' }))
        .statusCode,
    ).toBe(400);
  });

  it('vendedor não ajusta estoque (403)', async () => {
    const p = await makeProduct({ stockQty: 1 });
    const { cookie } = await loginAs(app, 'SELLER');
    expect(
      (await adjust(cookie, { productId: p.id, type: 'LOSS', quantity: 1, note: 'abc' }))
        .statusCode,
    ).toBe(403);
  });

  it('produto inexistente → 404', async () => {
    const res = await adjust(stockist, {
      productId: '0190f5d2-0000-7000-8000-000000000000',
      type: 'ADJUSTMENT_IN',
      quantity: 1,
      note: 'abc',
    });
    expect(res.statusCode).toBe(404);
  });
});

describe('livro-razão', () => {
  it('o banco recusa alterar ou apagar movimentos', async () => {
    const p = await makeProduct({ stockQty: 5 });
    await expect(
      prisma.$executeRawUnsafe(`UPDATE stock_movements SET quantity = 99`),
    ).rejects.toThrow(/imutável/);
    await expect(prisma.$executeRawUnsafe(`DELETE FROM stock_movements`)).rejects.toThrow(
      /imutável/,
    );
    expect(await ledgerSum(p.id)).toBe(5);
  });

  it('lista movimentos do produto do mais novo para o mais antigo, com o responsável', async () => {
    const p = await makeProduct({ stockQty: 10, costCents: 100 });
    await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: 1, note: 'quebra' });
    const res = await app.inject({
      method: 'GET',
      url: `/api/stock/movements?productId=${p.id}`,
      headers: { cookie: stockist },
    });
    expect(res.statusCode).toBe(200);
    const { data, meta } = res.json();
    expect(meta.total).toBe(2);
    expect(data.map((m: { type: string }) => m.type)).toEqual(['LOSS', 'ADJUSTMENT_IN']);
    expect(data[0].user.name).toBeTruthy();
    expect(data[0].product).toMatchObject({ id: p.id, sku: p.sku });
  });

  it('filtra por tipo', async () => {
    const p = await makeProduct({ stockQty: 10 });
    await adjust(stockist, { productId: p.id, type: 'LOSS', quantity: 1, note: 'quebra' });
    const res = await app.inject({
      method: 'GET',
      url: '/api/stock/movements?type=LOSS',
      headers: { cookie: stockist },
    });
    expect(res.json().data).toHaveLength(1);
  });
});

describe('saldo inicial no cadastro', () => {
  it('cria movimento de entrada e define o custo', async () => {
    const cat = await prisma.category.create({ data: { name: 'Mercearia' } });
    const res = await app.inject({
      method: 'POST',
      url: '/api/products',
      headers: { cookie: stockist },
      payload: {
        sku: 'FEI-1KG',
        name: 'Feijão Carioca 1kg',
        categoryId: cat.id,
        priceCents: 899,
        initialStock: 10,
        initialCostCents: 450,
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ stockQty: 10, costCents: 450 });
    const movements = await prisma.stockMovement.findMany({ where: { productId: res.json().id } });
    expect(movements).toEqual([
      expect.objectContaining({
        type: 'ADJUSTMENT_IN',
        quantity: 10,
        balanceAfter: 10,
        note: 'Saldo inicial',
      }),
    ]);
  });
});
