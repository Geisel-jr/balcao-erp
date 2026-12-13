import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { paginationQuery } from '../../lib/pagination.js';
import { dateRangeQuery, idParams } from '../../lib/schemas.js';
import { actorOf } from '../audit/log.js';
import { requirePermission } from '../auth/plugin.js';
import { createPurchase, getPurchase, listPurchases, purchaseBody } from './service.js';

const tags = ['Entradas'];

export const purchaseRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get(
    '/',
    {
      preValidation: requirePermission('purchases:read'),
      schema: {
        tags,
        querystring: paginationQuery
          .extend(dateRangeQuery.shape)
          .extend({ supplierId: z.uuid().optional() }),
      },
    },
    (req) => listPurchases(req.query),
  );

  app.get(
    '/:id',
    { preValidation: requirePermission('purchases:read'), schema: { tags, params: idParams } },
    (req) => getPurchase(req.params.id),
  );

  app.post(
    '/',
    {
      preValidation: requirePermission('purchases:create'),
      schema: { tags, summary: 'Lançar nota de entrada', body: purchaseBody },
    },
    async (req, reply) => reply.status(201).send(await createPurchase(req.body, actorOf(req))),
  );
};
