import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { PaymentMethod, SaleStatus } from '../../generated/prisma/enums.js';
import {
  badRequest,
  conflict,
  insufficientStock,
  notFound,
  type StockShortage,
} from '../../lib/errors.js';
import { paginate, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { optionalText, uniqueProducts } from '../../lib/schemas.js';
import { audit, type Actor } from '../audit/log.js';
import { applyMovement, lockProducts } from '../stock/ledger.js';

export const saleBody = z.object({
  items: z
    .array(
      z.object({
        productId: z.uuid(),
        quantity: z.number().int().positive().max(100_000),
      }),
    )
    .min(1, 'O carrinho está vazio')
    .max(300)
    .superRefine(uniqueProducts),
  discountCents: z.number().int().min(0).default(0),
  paymentMethod: z.enum(PaymentMethod),
  customerName: optionalText(120),
});

export type SaleInput = z.infer<typeof saleBody>;

export const saleListQuery = z.object({
  status: z.enum(SaleStatus).optional(),
  paymentMethod: z.enum(PaymentMethod).optional(),
  userId: z.uuid().optional(),
  number: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

const detailInclude = {
  user: { select: { id: true, name: true } },
  canceledBy: { select: { id: true, name: true } },
  items: {
    include: { product: { select: { id: true, sku: true, name: true, unit: true } } },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.SaleInclude;

/** Visibilidade: quem não tem `sales:read_all` só enxerga as próprias vendas. */
export interface SaleScope {
  userId: string;
  readAll: boolean;
}

export async function createSale(input: SaleInput, actor: Actor, opts: { at?: Date } = {}) {
  return prisma.$transaction(async (tx) => {
    const locked = await lockProducts(
      tx,
      input.items.map((i) => i.productId),
    );

    const shortages: StockShortage[] = [];
    const lines = input.items.map((item) => {
      const product = locked.get(item.productId);
      if (!product) throw notFound('Produto não encontrado.');
      if (!product.active)
        throw conflict(`O produto "${product.name}" está inativo e não pode ser vendido.`);
      if (product.stock_qty < item.quantity) {
        shortages.push({
          productId: product.id,
          name: product.name,
          available: product.stock_qty,
          requested: item.quantity,
        });
      }
      return {
        productId: product.id,
        quantity: item.quantity,
        unitPriceCents: product.price_cents,
        unitCostCents: product.cost_cents,
        totalCents: product.price_cents * item.quantity,
      };
    });
    if (shortages.length) throw insufficientStock(shortages);

    const subtotalCents = lines.reduce((sum, l) => sum + l.totalCents, 0);
    if (input.discountCents > subtotalCents) {
      throw badRequest('O desconto não pode ser maior que o subtotal.', [
        { path: 'discountCents', message: 'Desconto maior que o subtotal' },
      ]);
    }

    const sale = await tx.sale.create({
      data: {
        userId: actor.id,
        customerName: input.customerName,
        paymentMethod: input.paymentMethod,
        subtotalCents,
        discountCents: input.discountCents,
        totalCents: subtotalCents - input.discountCents,
        items: { create: lines },
        ...(opts.at && { createdAt: opts.at }),
      },
    });

    for (const line of lines) {
      await applyMovement(tx, {
        productId: line.productId,
        type: 'SALE',
        quantity: line.quantity,
        unitCostCents: line.unitCostCents,
        userId: actor.id,
        saleId: sale.id,
        note: `Venda #${sale.number}`,
        at: opts.at,
      });
    }

    await audit(
      tx,
      actor,
      'sale.create',
      'sale',
      sale.id,
      {
        number: sale.number,
        totalCents: sale.totalCents,
        items: lines.length,
        paymentMethod: sale.paymentMethod,
      },
      opts.at,
    );
    return tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: detailInclude });
  });
}

export async function cancelSale(
  id: string,
  reason: string,
  actor: Actor,
  opts: { at?: Date } = {},
) {
  return prisma.$transaction(async (tx) => {
    // Trava a venda: dois cancelamentos simultâneos não devolvem o estoque duas vezes.
    const [row] = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM sales WHERE id = ${id}::uuid FOR UPDATE`;
    if (!row) throw notFound('Venda não encontrada.');
    const sale = await tx.sale.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (sale.status === 'CANCELED') throw conflict('Esta venda já foi cancelada.');

    // Mesma ordem de trava da venda (por id), senão um cancelamento e uma venda
    // simultâneos dos mesmos produtos podem se bloquear em ciclo.
    await lockProducts(
      tx,
      sale.items.map((i) => i.productId),
    );

    for (const item of sale.items) {
      await applyMovement(tx, {
        productId: item.productId,
        type: 'SALE_CANCEL',
        quantity: item.quantity,
        unitCostCents: item.unitCostCents,
        userId: actor.id,
        saleId: sale.id,
        note: `Cancelamento da venda #${sale.number}`,
        at: opts.at,
      });
    }

    const updated = await tx.sale.update({
      where: { id },
      data: {
        status: 'CANCELED',
        canceledAt: opts.at ?? new Date(),
        canceledById: actor.id,
        cancelReason: reason,
      },
      include: detailInclude,
    });
    await audit(tx, actor, 'sale.cancel', 'sale', id, { number: sale.number, reason }, opts.at);
    return updated;
  });
}

export async function listSales(
  q: z.infer<typeof saleListQuery> & { page: number; pageSize: number },
  scope: SaleScope,
) {
  const where: Prisma.SaleWhereInput = {
    status: q.status,
    paymentMethod: q.paymentMethod,
    number: q.number,
    userId: scope.readAll ? q.userId : scope.userId,
    ...((q.from || q.to) && { createdAt: { gte: q.from, lte: q.to } }),
  };
  const [total, rows, totals] = await prisma.$transaction([
    prisma.sale.count({ where }),
    prisma.sale.findMany({
      where,
      include: { user: { select: { id: true, name: true } }, _count: { select: { items: true } } },
      orderBy: { createdAt: 'desc' },
      ...skipTake(q.page, q.pageSize),
    }),
    prisma.sale.aggregate({ where: { ...where, status: 'COMPLETED' }, _sum: { totalCents: true } }),
  ]);
  return {
    data: rows.map(({ _count, ...s }) => ({ ...s, itemCount: _count.items })),
    meta: paginate(total, q.page, q.pageSize),
    summary: { completedTotalCents: totals._sum.totalCents ?? 0 },
  };
}

export async function getSale(id: string, scope: SaleScope) {
  const sale = await prisma.sale.findUnique({ where: { id }, include: detailInclude });
  // 404 (e não 403) para não revelar que a venda existe.
  if (!sale || (!scope.readAll && sale.userId !== scope.userId)) {
    throw notFound('Venda não encontrada.');
  }
  return sale;
}
