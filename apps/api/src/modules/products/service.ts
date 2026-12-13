import type { Prisma } from '../../generated/prisma/client.js';
import { notFound } from '../../lib/errors.js';
import { paginate, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { audit, type Actor } from '../audit/log.js';
import { applyMovement } from '../stock/ledger.js';
import type { ProductCreateInput, ProductInput, productListQuery } from './schemas.js';
import type { z } from 'zod';

const listInclude = {
  category: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
} satisfies Prisma.ProductInclude;

type ListQuery = z.infer<typeof productListQuery> & { page: number; pageSize: number };

export async function listProducts(q: ListQuery) {
  const where: Prisma.ProductWhereInput = {
    ...(q.active !== 'all' && { active: q.active === 'true' }),
    categoryId: q.categoryId,
    supplierId: q.supplierId,
    ...(q.lowStock && { minStock: { gt: 0 }, stockQty: { lte: prisma.product.fields.minStock } }),
    // Cada palavra precisa aparecer no nome, no SKU ou no código de barras, em qualquer ordem.
    ...(q.search && {
      AND: q.search
        .split(/\s+/)
        .filter(Boolean)
        .map((term) => ({
          OR: [
            { name: { contains: term, mode: 'insensitive' as const } },
            { sku: { contains: term, mode: 'insensitive' as const } },
            { barcode: { startsWith: term } },
          ],
        })),
    }),
  };
  const [total, data] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: listInclude,
      orderBy: [{ [q.sort]: q.order }, { id: 'asc' }],
      ...skipTake(q.page, q.pageSize),
    }),
  ]);
  return { data, meta: paginate(total, q.page, q.pageSize) };
}

export async function getProduct(id: string) {
  const product = await prisma.product.findUnique({ where: { id }, include: listInclude });
  if (!product) throw notFound('Produto não encontrado.');
  return product;
}

export async function lookupProduct(code: string) {
  const normalized = code.trim();
  const product = await prisma.product.findFirst({
    where: {
      active: true,
      OR: [{ sku: normalized.toUpperCase() }, { barcode: normalized }],
    },
    include: listInclude,
  });
  if (!product) throw notFound('Nenhum produto ativo com esse código.');
  return product;
}

export async function createProduct(input: ProductCreateInput, actor: Actor) {
  const { initialStock, initialCostCents, ...data } = input;
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({ data });
    if (initialStock > 0) {
      await applyMovement(tx, {
        productId: product.id,
        type: 'ADJUSTMENT_IN',
        quantity: initialStock,
        unitCostCents: initialCostCents,
        userId: actor.id,
        note: 'Saldo inicial',
      });
    }
    await audit(tx, actor, 'product.create', 'product', product.id, input);
    return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: listInclude });
  });
}

export async function updateProduct(id: string, input: ProductInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.product.findUnique({ where: { id } });
    if (!before) throw notFound('Produto não encontrado.');
    const product = await tx.product.update({ where: { id }, data: input, include: listInclude });
    const changes = Object.fromEntries(
      Object.entries(input)
        .filter(([k, v]) => before[k as keyof typeof before] !== v)
        .map(([k, v]) => [k, { from: before[k as keyof typeof before], to: v }]),
    );
    await audit(tx, actor, 'product.update', 'product', id, changes);
    return product;
  });
}
