import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { conflict, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { idParams, optionalText } from '../../lib/schemas.js';
import { actorOf, audit } from '../audit/log.js';
import { requirePermission } from '../auth/plugin.js';

const body = z.object({
  name: z.string().trim().min(2).max(80),
  description: optionalText(500),
});

const tags = ['Categorias'];

export const categoryRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get(
    '/',
    { preValidation: requirePermission('products:read'), schema: { tags } },
    async () => {
      const rows = await prisma.category.findMany({
        orderBy: { name: 'asc' },
        include: { _count: { select: { products: true } } },
      });
      return {
        data: rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })),
      };
    },
  );

  app.post(
    '/',
    { preValidation: requirePermission('products:write'), schema: { tags, body } },
    async (req, reply) => {
      const category = await prisma.$transaction(async (tx) => {
        const c = await tx.category.create({ data: req.body });
        await audit(tx, actorOf(req), 'category.create', 'category', c.id, req.body);
        return c;
      });
      return reply.status(201).send(category);
    },
  );

  app.put(
    '/:id',
    {
      preValidation: requirePermission('products:write'),
      schema: { tags, params: idParams, body },
    },
    async (req) =>
      prisma.$transaction(async (tx) => {
        const c = await tx.category.update({ where: { id: req.params.id }, data: req.body });
        await audit(tx, actorOf(req), 'category.update', 'category', c.id, req.body);
        return c;
      }),
  );

  app.delete(
    '/:id',
    { preValidation: requirePermission('products:write'), schema: { tags, params: idParams } },
    async (req, reply) => {
      const category = await prisma.category.findUnique({
        where: { id: req.params.id },
        include: { _count: { select: { products: true } } },
      });
      if (!category) throw notFound('Categoria não encontrada.');
      if (category._count.products > 0) {
        throw conflict(
          `A categoria tem ${category._count.products} produtos. Mova-os antes de excluir.`,
        );
      }
      await prisma.$transaction(async (tx) => {
        await tx.category.delete({ where: { id: category.id } });
        await audit(tx, actorOf(req), 'category.delete', 'category', category.id, {
          name: category.name,
        });
      });
      return reply.status(204).send();
    },
  );
};
