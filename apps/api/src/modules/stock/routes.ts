import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { MovementType } from '../../generated/prisma/enums.js';
import { paginate, paginationQuery, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { dateRangeQuery } from '../../lib/schemas.js';
import { actorOf, audit } from '../audit/log.js';
import { requirePermission } from '../auth/plugin.js';
import { applyMovement } from './ledger.js';

const tags = ['Estoque'];

const adjustmentBody = z.object({
  productId: z.uuid(),
  type: z.enum(['ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'LOSS']),
  quantity: z.number().int().positive().max(1_000_000),
  unitCostCents: z.number().int().min(0).optional(),
  note: z.string().trim().min(3, 'Explique o motivo do ajuste').max(500),
});

export const movementInclude = {
  product: { select: { id: true, sku: true, name: true, unit: true } },
  user: { select: { id: true, name: true } },
  sale: { select: { id: true, number: true } },
  purchase: { select: { id: true, number: true } },
} satisfies Prisma.StockMovementInclude;

export const stockRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get(
    '/movements',
    {
      preValidation: requirePermission('stock:read'),
      schema: {
        tags,
        summary: 'Livro-razão (kardex) de movimentações',
        querystring: paginationQuery.extend(dateRangeQuery.shape).extend({
          productId: z.uuid().optional(),
          type: z.enum(MovementType).optional(),
        }),
      },
    },
    async (req) => {
      const { page, pageSize, productId, type, from, to } = req.query;
      const where: Prisma.StockMovementWhereInput = {
        productId,
        type,
        ...((from || to) && { createdAt: { gte: from, lte: to } }),
      };
      const [total, data] = await prisma.$transaction([
        prisma.stockMovement.count({ where }),
        prisma.stockMovement.findMany({
          where,
          include: movementInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...skipTake(page, pageSize),
        }),
      ]);
      return { data, meta: paginate(total, page, pageSize) };
    },
  );

  app.post(
    '/adjustments',
    {
      preValidation: requirePermission('stock:adjust'),
      schema: { tags, summary: 'Ajuste manual, perda ou entrada avulsa', body: adjustmentBody },
    },
    async (req, reply) => {
      const actor = actorOf(req);
      const movement = await prisma.$transaction(async (tx) => {
        const m = await applyMovement(tx, {
          ...req.body,
          unitCostCents: req.body.type === 'ADJUSTMENT_IN' ? req.body.unitCostCents : undefined,
          userId: actor.id,
        });
        await audit(tx, actor, 'stock.adjust', 'product', m.productId, {
          type: m.type,
          quantity: m.quantity,
          balanceAfter: m.balanceAfter,
          note: m.note,
        });
        return tx.stockMovement.findUniqueOrThrow({
          where: { id: m.id },
          include: movementInclude,
        });
      });
      return reply.status(201).send(movement);
    },
  );
};
