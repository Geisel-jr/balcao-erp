import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { ledgerSum, loginAs, makeProduct, resetDb } from './helpers.js';

let app: App;
let stockist: string;
let supplierId: string;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb();
  stockist = (await loginAs(app, 'STOCKIST')).cookie;
  supplierId = (await prisma.supplier.create({ data: { name: 'Atacadão Central' } })).id;
});

const createPurchase = (payload: object, cookie = stockist) =>
  app.inject({ method: 'POST', url: '/api/purchases', payload, headers: { cookie } });

describe('entradas de mercadoria', () => {
  it('soma o saldo, recalcula o custo médio e grava o movimento ligado à nota', async () => {
    const p = await makeProduct({ stockQty: 10, costCents: 500 });
    const res = await createPurchase({
      supplierId,
      invoiceNumber: '000123',
      items: [{ productId: p.id, quantity: 10, unitCostCents: 700 }],
    });
    expect(res.statusCode).toBe(201);
    const purchase = res.json();
    expect(purchase).toMatchObject({ number: 1, totalCents: 7000, invoiceNumber: '000123' });
    const after = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
    expect(after).toMatchObject({ stockQty: 20, costCents: 600 });
    expect(await ledgerSum(p.id)).toBe(20);
    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { purchaseId: purchase.id },
    });
    expect(movement).toMatchObject({
      type: 'PURCHASE',
      quantity: 10,
      balanceAfter: 20,
      unitCostCents: 700,
    });
  });

  it('total é a soma de quantidade × custo de todos os itens', async () => {
    const a = await makeProduct();
    const b = await makeProduct();
    const res = await createPurchase({
      supplierId,
      items: [
        { productId: a.id, quantity: 3, unitCostCents: 1250 },
        { productId: b.id, quantity: 12, unitCostCents: 199 },
      ],
    });
    expect(res.json().totalCents).toBe(3 * 1250 + 12 * 199);
  });

  it('produto repetido na mesma nota → 400', async () => {
    const p = await makeProduct();
    const res = await createPurchase({
      supplierId,
      items: [
        { productId: p.id, quantity: 1, unitCostCents: 100 },
        { productId: p.id, quantity: 2, unitCostCents: 100 },
      ],
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details[0].message).toMatch(/repetido/);
  });

  it('nota sem itens → 400', async () => {
    expect((await createPurchase({ supplierId, items: [] })).statusCode).toBe(400);
  });

  it('fornecedor inativo → 409', async () => {
    const p = await makeProduct();
    await prisma.supplier.update({ where: { id: supplierId }, data: { active: false } });
    const res = await createPurchase({
      supplierId,
      items: [{ productId: p.id, quantity: 1, unitCostCents: 1 }],
    });
    expect(res.statusCode).toBe(409);
  });

  it('um produto inexistente desfaz a nota inteira', async () => {
    const p = await makeProduct();
    const res = await createPurchase({
      supplierId,
      items: [
        { productId: p.id, quantity: 5, unitCostCents: 100 },
        { productId: '0190f5d2-0000-7000-8000-000000000000', quantity: 1, unitCostCents: 100 },
      ],
    });
    expect(res.statusCode).toBe(404);
    expect(await prisma.purchase.count()).toBe(0);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty).toBe(0);
  });

  it('vendedor não lança entrada (403)', async () => {
    const p = await makeProduct();
    const { cookie } = await loginAs(app, 'SELLER');
    const res = await createPurchase(
      { supplierId, items: [{ productId: p.id, quantity: 1, unitCostCents: 1 }] },
      cookie,
    );
    expect(res.statusCode).toBe(403);
  });

  it('lista com filtro de fornecedor e mostra o detalhe com itens', async () => {
    const p = await makeProduct({ name: 'Leite Integral 1L' });
    const other = await prisma.supplier.create({ data: { name: 'Laticínios Serra' } });
    const created = (
      await createPurchase({
        supplierId,
        items: [{ productId: p.id, quantity: 2, unitCostCents: 400 }],
      })
    ).json();
    await createPurchase({
      supplierId: other.id,
      items: [{ productId: p.id, quantity: 1, unitCostCents: 400 }],
    });

    const list = await app.inject({
      method: 'GET',
      url: `/api/purchases?supplierId=${supplierId}`,
      headers: { cookie: stockist },
    });
    expect(list.json().meta.total).toBe(1);
    expect(list.json().data[0]).toMatchObject({
      supplier: { name: 'Atacadão Central' },
      itemCount: 1,
    });

    const detail = await app.inject({
      method: 'GET',
      url: `/api/purchases/${created.id}`,
      headers: { cookie: stockist },
    });
    expect(detail.json().items[0]).toMatchObject({
      quantity: 2,
      unitCostCents: 400,
      totalCents: 800,
      product: { name: 'Leite Integral 1L' },
    });
  });
});
