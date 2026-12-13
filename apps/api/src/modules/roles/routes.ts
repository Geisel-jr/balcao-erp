import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { conflict, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { idParams, optionalText } from '../../lib/schemas.js';
import { actorOf, audit } from '../audit/log.js';
import { PERMISSIONS, isPermissionKey } from '../auth/permissions.js';
import { requirePermission } from '../auth/plugin.js';

const tags = ['Perfis de acesso'];

const keys = z
  .array(
    z
      .string()
      .refine(isPermissionKey, { error: (iss) => `Permissão desconhecida: ${String(iss.input)}` }),
  )
  .max(100)
  .transform((list) => [...new Set(list)].sort());

const roleWithPermissions = {
  permissions: { select: { permissionKey: true } },
  _count: { select: { users: true } },
} as const;

type RoleRow = Awaited<ReturnType<typeof findRole>>;
const findRole = (id: string) =>
  prisma.role.findUniqueOrThrow({ where: { id }, include: roleWithPermissions });

const serialize = ({ permissions, _count, ...role }: RoleRow) => ({
  ...role,
  permissions: permissions.map((p) => p.permissionKey).sort(),
  userCount: _count.users,
});

export const roleRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);
  app.addHook('preValidation', requirePermission('users:manage'));

  app.get('/permissions', { schema: { tags, summary: 'Catálogo de permissões' } }, () => ({
    data: Object.entries(PERMISSIONS).map(([key, meta]) => ({ key, ...meta })),
  }));

  app.get('/roles', { schema: { tags } }, async () => {
    const roles = await prisma.role.findMany({
      include: roleWithPermissions,
      orderBy: { createdAt: 'asc' },
    });
    return { data: roles.map(serialize) };
  });

  app.post(
    '/roles',
    {
      schema: {
        tags,
        body: z.object({
          name: z
            .string()
            .trim()
            .toUpperCase()
            .regex(/^[A-Z][A-Z0-9_]{2,39}$/, 'Use de 3 a 40 letras, números ou _'),
          label: z.string().trim().min(2).max(80),
          description: optionalText(300),
          keys,
        }),
      },
    },
    async (req, reply) => {
      const { keys: permissionKeys, ...data } = req.body;
      const role = await prisma.$transaction(async (tx) => {
        const r = await tx.role.create({
          data: {
            ...data,
            permissions: { create: permissionKeys.map((permissionKey) => ({ permissionKey })) },
          },
        });
        await audit(tx, actorOf(req), 'role.create', 'role', r.id, req.body);
        return r;
      });
      return reply.status(201).send(serialize(await findRole(role.id)));
    },
  );

  app.put(
    '/roles/:id/permissions',
    {
      schema: {
        tags,
        summary: 'Definir as permissões de um perfil',
        params: idParams,
        body: z.object({ keys }),
      },
    },
    async (req) => {
      const { id } = req.params;
      const role = await prisma.role.findUnique({ where: { id }, include: roleWithPermissions });
      if (!role) throw notFound('Perfil não encontrado.');
      if (id === req.auth.role.id && !req.body.keys.includes('users:manage')) {
        throw conflict(
          'Você perderia o acesso à gestão de usuários. Use outro administrador para isso.',
        );
      }
      const before = role.permissions.map((p) => p.permissionKey);
      const after: string[] = req.body.keys;
      await prisma.$transaction(async (tx) => {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        await tx.rolePermission.createMany({
          data: req.body.keys.map((permissionKey) => ({ roleId: id, permissionKey })),
        });
        await audit(tx, actorOf(req), 'role.permissions', 'role', id, {
          added: after.filter((k) => !before.includes(k)),
          removed: before.filter((k) => !after.includes(k)),
        });
      });
      return serialize(await findRole(id));
    },
  );

  app.delete('/roles/:id', { schema: { tags, params: idParams } }, async (req, reply) => {
    const role = await prisma.role.findUnique({
      where: { id: req.params.id },
      include: roleWithPermissions,
    });
    if (!role) throw notFound('Perfil não encontrado.');
    if (role._count.users > 0) {
      throw conflict(
        `O perfil tem ${role._count.users} usuário(s). Mova-os para outro perfil antes.`,
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.role.delete({ where: { id: role.id } });
      await audit(tx, actorOf(req), 'role.delete', 'role', role.id, { name: role.name });
    });
    return reply.status(204).send();
  });
};
