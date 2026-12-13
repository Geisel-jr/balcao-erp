import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { paginationQuery } from '../../lib/pagination.js';
import { idParams } from '../../lib/schemas.js';
import { actorOf } from '../audit/log.js';
import { requirePermission } from '../auth/plugin.js';
import { productBody, productCreateBody, productListQuery } from './schemas.js';
import {
  createProduct,
  getProduct,
  listProducts,
  lookupProduct,
  updateProduct,
} from './service.js';

const tags = ['Produtos'];

export const productRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);
  const read = requirePermission('products:read');
  const write = requirePermission('products:write');

  app.get(
    '/',
    {
      preValidation: read,
      schema: { tags, querystring: paginationQuery.extend(productListQuery.shape) },
    },
    (req) => listProducts(req.query),
  );

  app.get(
    '/lookup',
    {
      preValidation: read,
      schema: {
        tags,
        summary: 'Busca exata por SKU ou código de barras (PDV)',
        querystring: z.object({ code: z.string().min(1).max(40) }),
      },
    },
    (req) => lookupProduct(req.query.code),
  );

  app.get('/:id', { preValidation: read, schema: { tags, params: idParams } }, (req) =>
    getProduct(req.params.id),
  );

  app.post(
    '/',
    { preValidation: write, schema: { tags, body: productCreateBody } },
    async (req, reply) => reply.status(201).send(await createProduct(req.body, actorOf(req))),
  );

  app.put(
    '/:id',
    { preValidation: write, schema: { tags, params: idParams, body: productBody } },
    (req) => updateProduct(req.params.id, req.body, actorOf(req)),
  );
};
