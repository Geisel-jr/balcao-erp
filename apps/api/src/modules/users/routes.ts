import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, notFound } from '../../lib/errors.js';
import { paginate, paginationQuery, skipTake } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { booleanQuery, idParams } from '../../lib/schemas.js';
import { actorOf, audit } from '../audit/log.js';
import { hashPassword } from '../auth/password.js';
import { requirePermission } from '../auth/plugin.js';

const tags = ['Usuários'];

const publicUser = {
  id: true,
  name: true,
  email: true,
  active: true,
  lastLoginAt: true,
  createdAt: true,
  role: { select: { id: true, name: true, label: true } },
} satisfies Prisma.UserSelect;

const base = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')),
  roleId: z.uuid('Selecione um perfil'),
  active: z.boolean().default(true),
});
const password = z.string().min(8, 'A senha precisa ter ao menos 8 caracteres').max(200);

async function assertRoleExists(roleId: string) {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    include: { permissions: { select: { permissionKey: true } } },
  });
  if (!role) throw notFound('Perfil não encontrado.');
  return role;
}

export const userRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);
  app.addHook('preValidation', requirePermission('users:manage'));

  app.get(
    '/',
    {
      schema: {
        tags,
        querystring: paginationQuery.extend({
          search: z.string().trim().optional(),
          roleId: z.uuid().optional(),
          active: booleanQuery.optional(),
        }),
      },
    },
    async (req) => {
      const { page, pageSize, search, roleId, active } = req.query;
      const where: Prisma.UserWhereInput = {
        roleId,
        active,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }),
      };
      const [total, data] = await prisma.$transaction([
        prisma.user.count({ where }),
        prisma.user.findMany({
          where,
          select: publicUser,
          orderBy: { name: 'asc' },
          ...skipTake(page, pageSize),
        }),
      ]);
      return { data, meta: paginate(total, page, pageSize) };
    },
  );

  app.post('/', { schema: { tags, body: base.extend({ password }) } }, async (req, reply) => {
    await assertRoleExists(req.body.roleId);
    const { password: plain, ...data } = req.body;
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { ...data, passwordHash: await hashPassword(plain) },
        select: publicUser,
      });
      await audit(tx, actorOf(req), 'user.create', 'user', u.id, { ...data });
      return u;
    });
    return reply.status(201).send(user);
  });

  app.put(
    '/:id',
    { schema: { tags, params: idParams, body: base.extend({ password: password.optional() }) } },
    async (req) => {
      const { id } = req.params;
      const { password: plain, ...data } = req.body;
      const current = await prisma.user.findUnique({ where: { id } });
      if (!current) throw notFound('Usuário não encontrado.');
      const role = await assertRoleExists(data.roleId);

      if (id === req.auth.id) {
        if (!data.active) throw conflict('Você não pode desativar o próprio usuário.');
        if (!role.permissions.some((p) => p.permissionKey === 'users:manage')) {
          throw conflict(
            'Você perderia o acesso à gestão de usuários. Peça a outro administrador.',
          );
        }
      }

      return prisma.$transaction(async (tx) => {
        const u = await tx.user.update({
          where: { id },
          data: { ...data, ...(plain && { passwordHash: await hashPassword(plain) }) },
          select: publicUser,
        });
        await audit(tx, actorOf(req), 'user.update', 'user', id, {
          ...data,
          passwordReset: Boolean(plain),
        });
        return u;
      });
    },
  );
};
