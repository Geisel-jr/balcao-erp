import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { paginationQuery } from '../../lib/pagination.js';
import { idParams } from '../../lib/schemas.js';
import { actorOf } from '../audit/log.js';
import { can, requirePermission } from '../auth/plugin.js';
import { cancelSale, createSale, getSale, listSales, saleBody, saleListQuery } from './service.js';

const tags = ['Vendas'];
const scopeOf = (req: FastifyRequest) => ({
  userId: req.auth.id,
  readAll: can(req, 'sales:read_all'),
});

export const saleRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get(
    '/',
    {
      preValidation: requirePermission('sales:read', 'sales:read_all'),
      schema: { tags, querystring: paginationQuery.extend(saleListQuery.shape) },
    },
    (req) => listSales(req.query, scopeOf(req)),
  );

  app.get(
    '/:id',
    {
      preValidation: requirePermission('sales:read', 'sales:read_all'),
      schema: { tags, params: idParams },
    },
    (req) => getSale(req.params.id, scopeOf(req)),
  );

  app.post(
    '/',
    {
      preValidation: requirePermission('sales:create'),
      schema: { tags, summary: 'Finalizar venda (PDV)', body: saleBody },
    },
    async (req, reply) => reply.status(201).send(await createSale(req.body, actorOf(req))),
  );

  app.post(
    '/:id/cancel',
    {
      preValidation: requirePermission('sales:cancel'),
      schema: {
        tags,
        summary: 'Cancelar venda e estornar o estoque',
        params: idParams,
        body: z.object({
          reason: z.string().trim().min(5, 'Informe o motivo do cancelamento').max(500),
        }),
      },
    },
    (req) => cancelSale(req.params.id, req.body.reason, actorOf(req)),
  );
};
