import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { isValidDocument, onlyDigits } from '../../lib/document.js';
import { notFound } from '../../lib/errors.js';
import { paginate, paginationQuery, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { booleanQuery, idParams, optionalText } from '../../lib/schemas.js';
import { actorOf, audit } from '../audit/log.js';
import { requirePermission } from '../auth/plugin.js';

const body = z.object({
  name: z.string().trim().min(2).max(160),
  document: z
    .string()
    .trim()
    .nullish()
    .transform((v) => (v ? onlyDigits(v) : null))
    .refine((v) => v === null || isValidDocument(v), 'CNPJ ou CPF inválido'),
  email: z
    .union([z.email(), z.literal('')])
    .nullish()
    .transform((v) => v || null),
  phone: optionalText(20),
  contactName: optionalText(120),
  active: z.boolean().default(true),
});

const tags = ['Fornecedores'];

export const supplierRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get(
    '/',
    {
      preValidation: requirePermission('products:read', 'purchases:read'),
      schema: {
        tags,
        querystring: paginationQuery.extend({
          search: z.string().trim().optional(),
          active: booleanQuery.optional(),
        }),
      },
    },
    async (req) => {
      const { page, pageSize, search, active } = req.query;
      const where: Prisma.SupplierWhereInput = {
        active,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { document: { contains: onlyDigits(search) || search } },
            { contactName: { contains: search, mode: 'insensitive' } },
          ],
        }),
      };
      const [total, rows] = await prisma.$transaction([
        prisma.supplier.count({ where }),
        prisma.supplier.findMany({
          where,
          orderBy: { name: 'asc' },
          include: { _count: { select: { products: true, purchases: true } } },
          ...skipTake(page, pageSize),
        }),
      ]);
      return {
        data: rows.map(({ _count, ...s }) => ({
          ...s,
          productCount: _count.products,
          purchaseCount: _count.purchases,
        })),
        meta: paginate(total, page, pageSize),
      };
    },
  );

  app.get(
    '/:id',
    {
      preValidation: requirePermission('products:read', 'purchases:read'),
      schema: { tags, params: idParams },
    },
    async (req) => {
      const s = await prisma.supplier.findUnique({ where: { id: req.params.id } });
      if (!s) throw notFound('Fornecedor não encontrado.');
      return s;
    },
  );

  app.post(
    '/',
    { preValidation: requirePermission('products:write'), schema: { tags, body } },
    async (req, reply) => {
      const supplier = await prisma.$transaction(async (tx) => {
        const s = await tx.supplier.create({ data: req.body });
        await audit(tx, actorOf(req), 'supplier.create', 'supplier', s.id, req.body);
        return s;
      });
      return reply.status(201).send(supplier);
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
        const s = await tx.supplier.update({ where: { id: req.params.id }, data: req.body });
        await audit(tx, actorOf(req), 'supplier.update', 'supplier', s.id, req.body);
        return s;
      }),
  );
};
