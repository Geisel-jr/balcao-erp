import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { classifyAbc, type AbcClass } from './abc.js';
import { STORE_TZ, addDays, daysBetween, type DateRange } from './range.js';

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/** Filtro de período sobre `s.created_at`, em dias do fuso da loja. */
const inRange = (r: DateRange) => Prisma.sql`
  s.created_at >= (${r.from}::date)::timestamp AT TIME ZONE ${STORE_TZ}
  AND s.created_at < (${r.to}::date + 1)::timestamp AT TIME ZONE ${STORE_TZ}`;

async function periodTotals(r: DateRange) {
  const [sales] = await prisma.$queryRaw<{ sales_count: number; revenue: bigint }[]>`
    SELECT COUNT(*)::int AS sales_count, COALESCE(SUM(s.total_cents), 0)::bigint AS revenue
    FROM sales s
    WHERE s.status = 'COMPLETED' AND ${inRange(r)}`;
  const [margin] = await prisma.$queryRaw<{ item_margin: bigint; discount: bigint }[]>`
    SELECT
      COALESCE((SELECT SUM((si.unit_price_cents - si.unit_cost_cents)::bigint * si.quantity)
                FROM sale_items si JOIN sales s ON s.id = si.sale_id
                WHERE s.status = 'COMPLETED' AND ${inRange(r)}), 0)::bigint AS item_margin,
      COALESCE((SELECT SUM(s.discount_cents) FROM sales s
                WHERE s.status = 'COMPLETED' AND ${inRange(r)}), 0)::bigint AS discount`;
  const revenueCents = n(sales?.revenue);
  const salesCount = sales?.sales_count ?? 0;
  return {
    revenueCents,
    salesCount,
    averageTicketCents: salesCount ? Math.round(revenueCents / salesCount) : 0,
    grossMarginCents: n(margin?.item_margin) - n(margin?.discount),
  };
}

export async function dashboard(r: DateRange) {
  const days = daysBetween(r.from, r.to);
  const previousRange = { from: addDays(r.from, -days), to: addDays(r.from, -1) };

  const [current, previous, daily, top, byPayment, byCategory, [stock], stockDaily] =
    await Promise.all([
      periodTotals(r),
      periodTotals(previousRange),
      prisma.$queryRaw<{ date: string; revenue: bigint; sales_count: number }[]>`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             COALESCE(SUM(s.total_cents), 0)::bigint AS revenue,
             COUNT(s.id)::int AS sales_count
      FROM generate_series(${r.from}::date, ${r.to}::date, interval '1 day') AS d(day)
      LEFT JOIN sales s
        ON s.status = 'COMPLETED' AND (s.created_at AT TIME ZONE ${STORE_TZ})::date = d.day::date
      GROUP BY d.day
      ORDER BY d.day`,
      prisma.$queryRaw<
        { product_id: string; sku: string; name: string; quantity: number; revenue: bigint }[]
      >`
      SELECT p.id AS product_id, p.sku, p.name,
             SUM(si.quantity)::int AS quantity, SUM(si.total_cents)::bigint AS revenue
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      JOIN products p ON p.id = si.product_id
      WHERE s.status = 'COMPLETED' AND ${inRange(r)}
      GROUP BY p.id
      ORDER BY revenue DESC, p.name
      LIMIT 5`,
      prisma.$queryRaw<{ method: string; revenue: bigint; sales_count: number }[]>`
      SELECT s.payment_method::text AS method, SUM(s.total_cents)::bigint AS revenue, COUNT(*)::int AS sales_count
      FROM sales s
      WHERE s.status = 'COMPLETED' AND ${inRange(r)}
      GROUP BY s.payment_method
      ORDER BY revenue DESC`,
      prisma.$queryRaw<{ category_id: string; name: string; revenue: bigint }[]>`
      SELECT c.id AS category_id, c.name, SUM(si.total_cents)::bigint AS revenue
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      JOIN products p ON p.id = si.product_id
      JOIN categories c ON c.id = p.category_id
      WHERE s.status = 'COMPLETED' AND ${inRange(r)}
      GROUP BY c.id
      ORDER BY revenue DESC`,
      prisma.$queryRaw<{ low_stock: number; stock_value: bigint }[]>`
      SELECT COUNT(*) FILTER (WHERE active AND min_stock > 0 AND stock_qty <= min_stock)::int AS low_stock,
             -- Produto inativo com saldo ainda é capital parado na prateleira.
             COALESCE(SUM(stock_qty::bigint * cost_cents), 0)::bigint AS stock_value
      FROM products`,
      // Capital em estoque ao fim de cada dia. Parte do valor de hoje (saldo × custo médio)
      // e volta no tempo desfazendo os fluxos do livro-razão (quantidade × custo do movimento)
      // registrados depois de cada dia. O último ponto é exatamente a valorização atual.
      prisma.$queryRaw<{ date: string; value: bigint }[]>`
      WITH current_value AS (
        SELECT COALESCE(SUM(stock_qty::bigint * cost_cents), 0) AS v FROM products
      ),
      after_range AS (
        SELECT COALESCE(SUM(m.quantity::bigint * COALESCE(m.unit_cost_cents, 0)), 0) AS v
        FROM stock_movements m
        WHERE m.created_at >= (${r.to}::date + 1)::timestamp AT TIME ZONE ${STORE_TZ}
      ),
      per_day AS (
        SELECT (m.created_at AT TIME ZONE ${STORE_TZ})::date AS day,
               SUM(m.quantity::bigint * COALESCE(m.unit_cost_cents, 0)) AS v
        FROM stock_movements m
        WHERE m.created_at >= (${r.from}::date)::timestamp AT TIME ZONE ${STORE_TZ}
          AND m.created_at < (${r.to}::date + 1)::timestamp AT TIME ZONE ${STORE_TZ}
        GROUP BY 1
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             ((SELECT v FROM current_value) - (SELECT v FROM after_range)
               - COALESCE(SUM(COALESCE(per_day.v, 0)) OVER (
                   ORDER BY d.day DESC ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0)
             )::bigint AS value
      FROM generate_series(${r.from}::date, ${r.to}::date, interval '1 day') AS d(day)
      LEFT JOIN per_day ON per_day.day = d.day::date
      ORDER BY d.day`,
    ]);

  return {
    range: r,
    ...current,
    marginPct: current.revenueCents ? current.grossMarginCents / current.revenueCents : 0,
    lowStockCount: stock?.low_stock ?? 0,
    stockValueCents: n(stock?.stock_value),
    previous,
    stockValueDaily: stockDaily.map((d) => ({ date: d.date, valueCents: n(d.value) })),
    dailySales: daily.map((d) => ({
      date: d.date,
      revenueCents: n(d.revenue),
      salesCount: d.sales_count,
    })),
    topProducts: top.map((t) => ({
      productId: t.product_id,
      sku: t.sku,
      name: t.name,
      quantity: t.quantity,
      revenueCents: n(t.revenue),
    })),
    byPaymentMethod: byPayment.map((p) => ({
      method: p.method,
      revenueCents: n(p.revenue),
      salesCount: p.sales_count,
    })),
    byCategory: byCategory.map((c) => ({
      categoryId: c.category_id,
      name: c.name,
      revenueCents: n(c.revenue),
    })),
  };
}

export async function salesReport(r: DateRange, groupBy: 'day' | 'month') {
  const unit = Prisma.raw(groupBy === 'day' ? `'day'` : `'month'`);
  const fmt = groupBy === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
  const rows = await prisma.$queryRaw<
    {
      period: string;
      sales_count: number;
      canceled_count: number;
      revenue: bigint;
      discount: bigint;
      cost: bigint;
    }[]
  >`
    SELECT to_char(date_trunc(${unit}, s.created_at AT TIME ZONE ${STORE_TZ}), ${fmt}) AS period,
           COUNT(*) FILTER (WHERE s.status = 'COMPLETED')::int AS sales_count,
           COUNT(*) FILTER (WHERE s.status = 'CANCELED')::int AS canceled_count,
           COALESCE(SUM(s.total_cents) FILTER (WHERE s.status = 'COMPLETED'), 0)::bigint AS revenue,
           COALESCE(SUM(s.discount_cents) FILTER (WHERE s.status = 'COMPLETED'), 0)::bigint AS discount,
           COALESCE(SUM(ic.cost) FILTER (WHERE s.status = 'COMPLETED'), 0)::bigint AS cost
    FROM sales s
    LEFT JOIN LATERAL (
      SELECT SUM(si.unit_cost_cents::bigint * si.quantity) AS cost
      FROM sale_items si WHERE si.sale_id = s.id
    ) ic ON true
    WHERE ${inRange(r)}
    GROUP BY 1
    ORDER BY 1`;
  const data = rows.map((row) => {
    const revenueCents = n(row.revenue);
    const costCents = n(row.cost);
    return {
      period: row.period,
      salesCount: row.sales_count,
      canceledCount: row.canceled_count,
      revenueCents,
      discountCents: n(row.discount),
      costCents,
      marginCents: revenueCents - costCents,
      averageTicketCents: row.sales_count ? Math.round(revenueCents / row.sales_count) : 0,
    };
  });
  const totals = data.reduce(
    (acc, d) => ({
      salesCount: acc.salesCount + d.salesCount,
      canceledCount: acc.canceledCount + d.canceledCount,
      revenueCents: acc.revenueCents + d.revenueCents,
      discountCents: acc.discountCents + d.discountCents,
      costCents: acc.costCents + d.costCents,
      marginCents: acc.marginCents + d.marginCents,
    }),
    {
      salesCount: 0,
      canceledCount: 0,
      revenueCents: 0,
      discountCents: 0,
      costCents: 0,
      marginCents: 0,
    },
  );
  return { range: r, groupBy, data, totals };
}

export async function abcReport(r: DateRange) {
  const rows = await prisma.$queryRaw<
    {
      product_id: string;
      sku: string;
      name: string;
      category: string;
      quantity: number;
      revenue: bigint;
    }[]
  >`
    SELECT p.id AS product_id, p.sku, p.name, c.name AS category,
           SUM(si.quantity)::int AS quantity, SUM(si.total_cents)::bigint AS revenue
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    JOIN products p ON p.id = si.product_id
    JOIN categories c ON c.id = p.category_id
    WHERE s.status = 'COMPLETED' AND ${inRange(r)}
    GROUP BY p.id, c.name`;
  const data = classifyAbc(
    rows.map((row) => ({
      productId: row.product_id,
      sku: row.sku,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      revenueCents: n(row.revenue),
    })),
  );
  const total = data.reduce((s, d) => s + d.revenueCents, 0);
  const summary = Object.fromEntries(
    (['A', 'B', 'C'] as AbcClass[]).map((cls) => {
      const items = data.filter((d) => d.class === cls);
      const revenueCents = items.reduce((s, d) => s + d.revenueCents, 0);
      return [
        cls,
        { products: items.length, revenueCents, share: total ? revenueCents / total : 0 },
      ];
    }),
  ) as Record<AbcClass, { products: number; revenueCents: number; share: number }>;
  return { range: r, data, summary };
}

export async function reorderReport() {
  const rows = await prisma.$queryRaw<
    {
      product_id: string;
      sku: string;
      name: string;
      unit: string;
      category: string;
      supplier_id: string | null;
      supplier: string | null;
      stock_qty: number;
      min_stock: number;
      cost_cents: number;
      sold_30d: number;
    }[]
  >`
    SELECT p.id AS product_id, p.sku, p.name, p.unit, c.name AS category,
           sup.id AS supplier_id, sup.name AS supplier,
           p.stock_qty, p.min_stock, p.cost_cents, COALESCE(v.sold, 0)::int AS sold_30d
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN suppliers sup ON sup.id = p.supplier_id
    LEFT JOIN (
      SELECT si.product_id, SUM(si.quantity) AS sold
      FROM sale_items si JOIN sales s ON s.id = si.sale_id
      WHERE s.status = 'COMPLETED' AND s.created_at >= now() - interval '30 days'
      GROUP BY si.product_id
    ) v ON v.product_id = p.id
    WHERE p.active AND p.min_stock > 0 AND p.stock_qty <= p.min_stock
    ORDER BY (p.stock_qty::float / p.min_stock), p.name`;
  const data = rows.map((row) => {
    const avgDaily = row.sold_30d / 30;
    // Repor até cobrir 30 dias de venda, nunca abaixo de 2× o mínimo.
    const target = Math.max(row.min_stock * 2, Math.ceil(avgDaily * 30));
    const suggestedQty = Math.max(0, target - row.stock_qty);
    return {
      productId: row.product_id,
      sku: row.sku,
      name: row.name,
      unit: row.unit,
      category: row.category,
      supplierId: row.supplier_id,
      supplier: row.supplier,
      stockQty: row.stock_qty,
      minStock: row.min_stock,
      sold30d: row.sold_30d,
      daysOfCover: avgDaily > 0 ? Math.floor(row.stock_qty / avgDaily) : null,
      suggestedQty,
      estimatedCostCents: suggestedQty * row.cost_cents,
    };
  });
  return {
    data,
    totals: {
      products: data.length,
      estimatedCostCents: data.reduce((s, d) => s + d.estimatedCostCents, 0),
    },
  };
}

export async function valuationReport() {
  const rows = await prisma.$queryRaw<
    {
      category_id: string;
      name: string;
      products: number;
      units: bigint;
      cost_value: bigint;
      sale_value: bigint;
    }[]
  >`
    SELECT c.id AS category_id, c.name, COUNT(p.id)::int AS products,
           COALESCE(SUM(p.stock_qty), 0)::bigint AS units,
           COALESCE(SUM(p.stock_qty::bigint * p.cost_cents), 0)::bigint AS cost_value,
           COALESCE(SUM(p.stock_qty::bigint * p.price_cents), 0)::bigint AS sale_value
    FROM categories c
    JOIN products p ON p.category_id = c.id AND (p.active OR p.stock_qty > 0)
    GROUP BY c.id
    ORDER BY cost_value DESC, c.name`;
  const data = rows.map((row) => {
    const costValueCents = n(row.cost_value);
    const saleValueCents = n(row.sale_value);
    return {
      categoryId: row.category_id,
      name: row.name,
      products: row.products,
      units: n(row.units),
      costValueCents,
      saleValueCents,
      potentialMarginCents: saleValueCents - costValueCents,
    };
  });
  const totals = data.reduce(
    (acc, d) => ({
      products: acc.products + d.products,
      units: acc.units + d.units,
      costValueCents: acc.costValueCents + d.costValueCents,
      saleValueCents: acc.saleValueCents + d.saleValueCents,
      potentialMarginCents: acc.potentialMarginCents + d.potentialMarginCents,
    }),
    { products: 0, units: 0, costValueCents: 0, saleValueCents: 0, potentialMarginCents: 0 },
  );
  return { data, totals };
}
