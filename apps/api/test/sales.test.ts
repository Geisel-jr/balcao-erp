import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { ledgerSum, loginAs, makeProduct, resetDb } from './helpers.js';

let app: App;
let seller: { cookie: string; user: { id: string } };
let manager: string;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb();
  seller = await loginAs(app, 'SELLER');
  manager = (await loginAs(app, 'MANAGER')).cookie;
});

const sell = (payload: object, cookie = seller.cookie) =>
  app.inject({ method: 'POST', url: '/api/sales', payload, headers: { cookie } });
const cancel = (id: string, cookie = manager, reason = 'Cliente desistiu') =>
  app.inject({
    method: 'POST',
    url: `/api/sales/${id}/cancel`,
    payload: { reason },
    headers: { cookie },
  });

describe('venda', () => {
  it('baixa o estoque, calcula o total e guarda snapshot de preço e custo', async () => {
    const p = await makeProduct({ stockQty: 10, costCents: 600, priceCents: 1000 });
    const res = await sell({
      items: [{ productId: p.id, quantity: 2 }],
      discountCents: 150,
      paymentMethod: 'PIX',
    });
    expect(res.statusCode).toBe(201);
    const sale = res.json();
    expect(sale).toMatchObject({
      subtotalCents: 2000,
      discountCents: 150,
      totalCents: 1850,
      status: 'COMPLETED',
      paymentMethod: 'PIX',
    });
    expect(sale.items[0]).toMatchObject({
      quantity: 2,
      unitPriceCents: 1000,
      unitCostCents: 600,
      totalCents: 2000,
    });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty).toBe(8);
    expect(await ledgerSum(p.id)).toBe(8);
  });

  it('o preço gravado não muda quando o produto muda depois', async () => {
    const p = await makeProduct({ stockQty: 5, priceCents: 1000 });
    const sale = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' })
    ).json();
    await prisma.product.update({ where: { id: p.id }, data: { priceCents: 5000 } });
    const detail = await app.inject({
      method: 'GET',
      url: `/api/sales/${sale.id}`,
      headers: { cookie: seller.cookie },
    });
    expect(detail.json().items[0].unitPriceCents).toBe(1000);
  });

  it('quantidade acima do saldo → 409 com o detalhe de cada item', async () => {
    const p = await makeProduct({ name: 'Café 500g', stockQty: 1 });
    const res = await sell({ items: [{ productId: p.id, quantity: 3 }], paymentMethod: 'CASH' });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: [{ productId: p.id, name: 'Café 500g', available: 1, requested: 3 }],
    });
    expect(await prisma.sale.count()).toBe(0);
  });

  it('duas vendas simultâneas da última unidade: só uma passa', async () => {
    const p = await makeProduct({ stockQty: 1 });
    const other = await loginAs(app, 'SELLER');
    const [a, b] = await Promise.all([
      sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' }),
      sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' }, other.cookie),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty).toBe(0);
    expect(await ledgerSum(p.id)).toBe(0);
  });

  it('desconto maior que o subtotal → 400', async () => {
    const p = await makeProduct({ stockQty: 5, priceCents: 1000 });
    const res = await sell({
      items: [{ productId: p.id, quantity: 1 }],
      discountCents: 1001,
      paymentMethod: 'CASH',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toMatch(/desconto/i);
  });

  it('produto inativo → 409', async () => {
    const p = await makeProduct({ stockQty: 5, active: false });
    const res = await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.message).toMatch(/inativo/i);
  });

  it('produto repetido → 400', async () => {
    const p = await makeProduct({ stockQty: 5 });
    const res = await sell({
      items: [
        { productId: p.id, quantity: 1 },
        { productId: p.id, quantity: 1 },
      ],
      paymentMethod: 'CASH',
    });
    expect(res.statusCode).toBe(400);
  });

  it('numeração sequencial', async () => {
    const p = await makeProduct({ stockQty: 5 });
    const n1 = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' })
    ).json().number;
    const n2 = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'DEBIT' })
    ).json().number;
    expect([n1, n2]).toEqual([1, 2]);
  });

  it('estoquista não vende (403)', async () => {
    const p = await makeProduct({ stockQty: 5 });
    const { cookie } = await loginAs(app, 'STOCKIST');
    expect(
      (await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' }, cookie))
        .statusCode,
    ).toBe(403);
  });
});

describe('cancelamento', () => {
  it('cancelamento trava os produtos na mesma ordem da venda (sem deadlock)', async () => {
    const first = await makeProduct({ stockQty: 100 });
    const second = await makeProduct({ stockQty: 100 });
    const [a, b] = [first, second].sort((x, y) => x.id.localeCompare(y.id));
    // Venda registrada na ordem [B, A]. Sem a trava ordenada, o cancelamento seguiria a
    // ordem em que o banco devolve os itens, que depende do plano de consulta.
    const sale = (
      await sell({
        items: [
          { productId: b!.id, quantity: 1 },
          { productId: a!.id, quantity: 1 },
        ],
        paymentMethod: 'CASH',
      })
    ).json();

    // Uma transação concorrente trava A e depois B, como faria outra venda.
    let canceling: Promise<{ statusCode: number }> | undefined;
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM products WHERE id = ${a!.id}::uuid FOR UPDATE`;
        canceling = Promise.resolve(cancel(sale.id)); // inject só dispara quando alguém chama then
        await new Promise((r) => setTimeout(r, 300));
        await tx.$queryRaw`SELECT id FROM products WHERE id = ${b!.id}::uuid FOR UPDATE`;
      },
      { timeout: 10_000 },
    );
    expect((await canceling!).statusCode).toBe(200);
  });

  it('devolve o estoque com movimentos SALE_CANCEL e marca a venda', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const sale = (
      await sell({ items: [{ productId: p.id, quantity: 4 }], paymentMethod: 'CASH' })
    ).json();
    const res = await cancel(sale.id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'CANCELED',
      cancelReason: 'Cliente desistiu',
      canceledBy: { id: expect.any(String) },
    });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty).toBe(10);
    const back = await prisma.stockMovement.findFirstOrThrow({
      where: { saleId: sale.id, type: 'SALE_CANCEL' },
    });
    expect(back).toMatchObject({ quantity: 4, balanceAfter: 10 });
  });

  it('não cancela duas vezes', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const sale = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' })
    ).json();
    await cancel(sale.id);
    const again = await cancel(sale.id);
    expect(again.statusCode).toBe(409);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty).toBe(10);
  });

  it('vendedor não cancela (403)', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const sale = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' })
    ).json();
    expect((await cancel(sale.id, seller.cookie)).statusCode).toBe(403);
  });

  it('motivo é obrigatório', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const sale = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' })
    ).json();
    expect((await cancel(sale.id, manager, 'ok')).statusCode).toBe(400);
  });
});

describe('consulta de vendas', () => {
  it('vendedor vê só as próprias vendas; gerente vê todas', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const other = await loginAs(app, 'SELLER');
    await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' });
    await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' }, other.cookie);

    const mine = await app.inject({
      method: 'GET',
      url: '/api/sales',
      headers: { cookie: seller.cookie },
    });
    expect(mine.json().meta.total).toBe(1);
    expect(mine.json().data[0].user.id).toBe(seller.user.id);

    const forced = await app.inject({
      method: 'GET',
      url: `/api/sales?userId=${other.user.id}`,
      headers: { cookie: seller.cookie },
    });
    expect(forced.json().meta.total).toBe(1);
    expect(forced.json().data[0].user.id).toBe(seller.user.id);

    const all = await app.inject({
      method: 'GET',
      url: '/api/sales',
      headers: { cookie: manager },
    });
    expect(all.json().meta.total).toBe(2);
  });

  it('vendedor que abre a venda de outro recebe 404', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const other = await loginAs(app, 'SELLER');
    const sale = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' }, other.cookie)
    ).json();
    const res = await app.inject({
      method: 'GET',
      url: `/api/sales/${sale.id}`,
      headers: { cookie: seller.cookie },
    });
    expect(res.statusCode).toBe(404);
  });

  it('filtra por status e período', async () => {
    const p = await makeProduct({ stockQty: 10 });
    const s1 = (
      await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' })
    ).json();
    await sell({ items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'CASH' });
    await cancel(s1.id);
    const canceled = await app.inject({
      method: 'GET',
      url: '/api/sales?status=CANCELED',
      headers: { cookie: manager },
    });
    expect(canceled.json().data.map((s: { id: string }) => s.id)).toEqual([s1.id]);
    const future = await app.inject({
      method: 'GET',
      url: '/api/sales?from=2099-01-01',
      headers: { cookie: manager },
    });
    expect(future.json().meta.total).toBe(0);
  });
});
