import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { paginate, paginationQuery, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { dateRangeQuery } from '../../lib/schemas.js';
import { requirePermission } from '../auth/plugin.js';

export const auditRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get(
    '/',
    {
      preValidation: requirePermission('audit:read'),
      schema: {
        tags: ['Auditoria'],
        querystring: paginationQuery.extend(dateRangeQuery.shape).extend({
          entity: z.string().max(40).optional(),
          action: z.string().max(60).optional(),
          entityId: z.string().max(40).optional(),
          userId: z.uuid().optional(),
        }),
      },
    },
    async (req) => {
      const { page, pageSize, entity, action, entityId, userId, from, to } = req.query;
      const where: Prisma.AuditLogWhereInput = {
        entity,
        entityId,
        userId,
        ...(action && { action: { startsWith: action } }),
        ...((from || to) && { createdAt: { gte: from, lte: to } }),
      };
      const [total, data] = await prisma.$transaction([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
          where,
          include: { user: { select: { id: true, name: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...skipTake(page, pageSize),
        }),
      ]);
      return { data, meta: paginate(total, page, pageSize) };
    },
  );
};
