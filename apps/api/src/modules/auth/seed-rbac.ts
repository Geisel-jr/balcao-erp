import type { PrismaClient } from '../../generated/prisma/client.js';
import { ALL_PERMISSIONS, PERMISSIONS, type PermissionKey } from './permissions.js';

export type RoleName = 'ADMIN' | 'MANAGER' | 'SELLER' | 'STOCKIST';

export const DEFAULT_ROLES: Record<
  RoleName,
  { label: string; description: string; permissions: PermissionKey[] }
> = {
  ADMIN: {
    label: 'Administrador',
    description: 'Acesso total, inclusive usuários e perfis.',
    permissions: ALL_PERMISSIONS,
  },
  MANAGER: {
    label: 'Gerente',
    description: 'Opera e acompanha a loja: estoque, vendas, cancelamentos e relatórios.',
    permissions: ALL_PERMISSIONS.filter((p) => p !== 'users:manage'),
  },
  SELLER: {
    label: 'Vendedor',
    description: 'Vende no PDV e consulta produtos e as próprias vendas.',
    permissions: ['products:read', 'stock:read', 'sales:create', 'sales:read'],
  },
  STOCKIST: {
    label: 'Estoquista',
    description: 'Cuida do cadastro, das entradas e dos ajustes de estoque.',
    permissions: [
      'products:read',
      'products:write',
      'stock:read',
      'stock:adjust',
      'purchases:read',
      'purchases:create',
    ],
  },
};

/**
 * Garante o catálogo de permissões e os perfis padrão. Idempotente: perfis que já
 * existem mantêm as permissões que o administrador configurou.
 */
export async function seedRbac(prisma: PrismaClient) {
  for (const [key, meta] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({
      where: { key },
      create: { key, ...meta },
      update: meta,
    });
  }

  for (const [name, role] of Object.entries(DEFAULT_ROLES)) {
    const existing = await prisma.role.findUnique({ where: { name } });
    if (existing) continue;
    await prisma.role.create({
      data: {
        name,
        label: role.label,
        description: role.description,
        permissions: { create: role.permissions.map((permissionKey) => ({ permissionKey })) },
      },
    });
  }
}
