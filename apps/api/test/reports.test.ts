import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { loginAs, makeProduct, resetDb } from './helpers.js';

let app: App;
let manager: string;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb();
  manager = (await loginAs(app, 'MANAGER')).cookie;
});

const get = (url: string, cookie = manager) =>
  app.inject({ method: 'GET', url, headers: { cookie } });
const sell = (
  items: { productId: string; quantity: number }[],
  discountCents = 0,
  paymentMethod = 'PIX',
) =>
  app.inject({
    method: 'POST',
    url: '/api/sales',
    payload: { items, discountCents, paymentMethod },
    headers: { cookie: manager },
  });

describe('painel', () => {
  it('ignora vendas canceladas e calcula margem descontando o desconto', async () => {
    const a = await makeProduct({ stockQty: 20, costCents: 600, priceCents: 1000 });
    const b = await makeProduct({ stockQty: 20, costCents: 200, priceCents: 500, minStock: 30 });
    await sell(
      [
        { productId: a.id, quantity: 2 },
        { productId: b.id, quantity: 6 },
      ],
      100,
      'PIX',
    ); // 5000 - 100
    const canceled = (await sell([{ productId: a.id, quantity: 5 }], 0, 'CASH')).json();
    await app.inject({
      method: 'POST',
      url: `/api/sales/${canceled.id}/cancel`,
      payload: { reason: 'teste de cancelamento' },
      headers: { cookie: manager },
    });

    const res = await get('/api/reports/dashboard');
    expect(res.statusCode).toBe(200);
    const d = res.json();
    expect(d).toMatchObject({
      revenueCents: 4900,
      salesCount: 1,
      averageTicketCents: 4900,
      grossMarginCents: (1000 - 600) * 2 + (500 - 200) * 6 - 100,
      lowStockCount: 1,
      stockValueCents: 18 * 600 + 14 * 200,
    });
    expect(d.marginPct).toBeCloseTo(2500 / 4900, 4);
    expect(d.byPaymentMethod).toEqual([{ method: 'PIX', revenueCents: 4900, salesCount: 1 }]);
    expect(d.topProducts[0]).toMatchObject({ productId: b.id, quantity: 6, revenueCents: 3000 });
    expect(d.dailySales).toHaveLength(30);
    expect(d.dailySales.at(-1)).toMatchObject({ revenueCents: 4900, salesCount: 1 });
    expect(d.previous).toMatchObject({ revenueCents: 0, salesCount: 0 });
    // Valor do estoque dia a dia, reconstruído pelo livro-razão (quantidade × custo de cada movimento)
    expect(d.stockValueDaily).toHaveLength(30);
    expect(d.stockValueDaily.at(-1)).toMatchObject({ valueCents: 18 * 600 + 14 * 200 });
    expect(d.stockValueDaily[0].date).toBe(d.range.from);
  });

  it('capital em estoque de hoje é o mesmo número do relatório de valorização', async () => {
    const a = await makeProduct({ stockQty: 10, costCents: 500 });
    // Entrada a outro custo: o custo médio arredonda (10×500 + 3×333) / 13 = 461,46 → 461
    await app.inject({
      method: 'POST',
      url: '/api/stock/adjustments',
      payload: {
        productId: a.id,
        type: 'ADJUSTMENT_IN',
        quantity: 3,
        unitCostCents: 333,
        note: 'bonificação',
      },
      headers: { cookie: manager },
    });
    // Produto descontinuado com saldo ainda é capital na prateleira.
    const old = await makeProduct({ stockQty: 4, costCents: 250 });
    await prisma.product.update({ where: { id: old.id }, data: { active: false } });

    const d = (await get('/api/reports/dashboard')).json();
    const v = (await get('/api/reports/valuation')).json();
    expect(v.totals.costValueCents).toBe(13 * 461 + 4 * 250);
    expect(d.stockValueCents).toBe(v.totals.costValueCents);
    expect(d.stockValueDaily.at(-1).valueCents).toBe(v.totals.costValueCents);
  });

  it('vendedor não vê relatórios (403)', async () => {
    const { cookie } = await loginAs(app, 'SELLER');
    expect((await get('/api/reports/dashboard', cookie)).statusCode).toBe(403);
  });

  it('período inválido → 400', async () => {
    expect((await get('/api/reports/dashboard?from=2026-12-10&to=2026-12-01')).statusCode).toBe(
      400,
    );
  });
});

describe('relatórios', () => {
  it('vendas por dia somam faturamento, custo e cancelamentos', async () => {
    const a = await makeProduct({ stockQty: 20, costCents: 600, priceCents: 1000 });
    await sell([{ productId: a.id, quantity: 1 }]);
    const c = (await sell([{ productId: a.id, quantity: 1 }])).json();
    await app.inject({
      method: 'POST',
      url: `/api/sales/${c.id}/cancel`,
      payload: { reason: 'teste de cancelamento' },
      headers: { cookie: manager },
    });
    const res = await get('/api/reports/sales?groupBy=day');
    const rows = res.json().data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      salesCount: 1,
      revenueCents: 1000,
      costCents: 600,
      marginCents: 400,
      canceledCount: 1,
    });
  });

  it('curva ABC por faturamento no período', async () => {
    const a = await makeProduct({ stockQty: 100, priceCents: 1000 });
    const b = await makeProduct({ stockQty: 100, priceCents: 100 });
    await sell([
      { productId: a.id, quantity: 9 },
      { productId: b.id, quantity: 10 },
    ]);
    const res = await get('/api/reports/abc');
    expect(
      res.json().data.map((r: { productId: string; class: string }) => [r.productId, r.class]),
    ).toEqual([
      [a.id, 'A'],
      [b.id, 'B'],
    ]);
    expect(res.json().summary.A).toMatchObject({ products: 1, revenueCents: 9000 });
  });

  it('reposição lista abaixo do mínimo com sugestão de compra', async () => {
    const low = await makeProduct({ stockQty: 2, minStock: 10, name: 'Óleo de Soja 900ml' });
    await makeProduct({ stockQty: 50, minStock: 10 });
    const res = await get('/api/reports/reorder');
    const rows = res.json().data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      productId: low.id,
      stockQty: 2,
      minStock: 10,
      suggestedQty: 18,
    });
  });

  it('valorização do estoque por categoria', async () => {
    await makeProduct({ stockQty: 10, costCents: 300, priceCents: 500 });
    const res = await get('/api/reports/valuation');
    expect(res.json().totals).toMatchObject({
      units: 10,
      costValueCents: 3000,
      saleValueCents: 5000,
    });
  });

  it('exporta CSV com cabeçalho de download', async () => {
    await makeProduct({ stockQty: 2, minStock: 10, name: 'Café "Pilão"; 500g' });
    const res = await get('/api/reports/reorder?format=csv');
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="reposicao-\d{4}-\d{2}-\d{2}\.csv"/,
    );
    expect(res.body).toContain('"Café ""Pilão""; 500g"');
  });
});
