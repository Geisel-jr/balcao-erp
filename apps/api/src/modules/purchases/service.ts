import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, notFound } from '../../lib/errors.js';
import { paginate, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { optionalText, uniqueProducts } from '../../lib/schemas.js';
import { audit, type Actor } from '../audit/log.js';
import { applyMovement, lockProducts } from '../stock/ledger.js';

export const purchaseBody = z.object({
  supplierId: z.uuid('Selecione o fornecedor'),
  invoiceNumber: optionalText(44),
  note: optionalText(1000),
  items: z
    .array(
      z.object({
        productId: z.uuid(),
        quantity: z.number().int().positive().max(1_000_000),
        unitCostCents: z.number().int().min(0).max(100_000_000),
      }),
    )
    .min(1, 'Inclua ao menos um item')
    .max(200)
    .superRefine(uniqueProducts),
});

export type PurchaseInput = z.infer<typeof purchaseBody>;

const detailInclude = {
  supplier: { select: { id: true, name: true, document: true } },
  user: { select: { id: true, name: true } },
  items: {
    include: { product: { select: { id: true, sku: true, name: true, unit: true } } },
    orderBy: { product: { name: 'asc' } },
  },
} satisfies Prisma.PurchaseInclude;

export async function createPurchase(input: PurchaseInput, actor: Actor, opts: { at?: Date } = {}) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId } });
    if (!supplier) throw notFound('Fornecedor não encontrado.');
    if (!supplier.active) throw conflict('Fornecedor inativo. Reative-o para lançar entradas.');

    const ids = input.items.map((i) => i.productId);
    const locked = await lockProducts(tx, ids);
    const missing = ids.filter((id) => !locked.has(id));
    if (missing.length) throw notFound('Produto não encontrado.');

    const items = input.items.map((i) => ({ ...i, totalCents: i.quantity * i.unitCostCents }));
    const purchase = await tx.purchase.create({
      data: {
        supplierId: supplier.id,
        invoiceNumber: input.invoiceNumber,
        note: input.note,
        userId: actor.id,
        totalCents: items.reduce((sum, i) => sum + i.totalCents, 0),
        items: { create: items },
        ...(opts.at && { createdAt: opts.at }),
      },
    });

    for (const item of items) {
      await applyMovement(tx, {
        productId: item.productId,
        type: 'PURCHASE',
        quantity: item.quantity,
        unitCostCents: item.unitCostCents,
        userId: actor.id,
        purchaseId: purchase.id,
        note: input.invoiceNumber ? `NF ${input.invoiceNumber}` : null,
        at: opts.at,
      });
    }

    await audit(
      tx,
      actor,
      'purchase.create',
      'purchase',
      purchase.id,
      {
        number: purchase.number,
        supplier: supplier.name,
        totalCents: purchase.totalCents,
        items: items.length,
      },
      opts.at,
    );
    return tx.purchase.findUniqueOrThrow({ where: { id: purchase.id }, include: detailInclude });
  });
}

export async function listPurchases(q: {
  page: number;
  pageSize: number;
  supplierId?: string;
  from?: Date;
  to?: Date;
}) {
  const where: Prisma.PurchaseWhereInput = {
    supplierId: q.supplierId,
    ...((q.from || q.to) && { createdAt: { gte: q.from, lte: q.to } }),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where,
      include: {
        supplier: { select: { id: true, name: true } },
        user: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
      ...skipTake(q.page, q.pageSize),
    }),
  ]);
  return {
    data: rows.map(({ _count, ...p }) => ({ ...p, itemCount: _count.items })),
    meta: paginate(total, q.page, q.pageSize),
  };
}

export async function getPurchase(id: string) {
  const purchase = await prisma.purchase.findUnique({ where: { id }, include: detailInclude });
  if (!purchase) throw notFound('Entrada não encontrada.');
  return purchase;
}
