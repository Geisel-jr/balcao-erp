import type { App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { seedRbac, type RoleName } from '../src/modules/auth/seed-rbac.js';

export const DEFAULT_PASSWORD = 'senha-forte-123';
let seq = 0;
let passwordHash: string | undefined;

export async function resetDb() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE audit_logs, stock_movements, sale_items, sales, purchase_items, purchases,
       products, suppliers, categories, users, role_permissions, roles, permissions
     RESTART IDENTITY CASCADE`,
  );
  await seedRbac(prisma);
}

export async function createUser(
  role: RoleName,
  overrides: Partial<{ name: string; email: string; active: boolean }> = {},
) {
  seq += 1;
  passwordHash ??= await hashPassword(DEFAULT_PASSWORD);
  const roleRow = await prisma.role.findUniqueOrThrow({ where: { name: role } });
  return prisma.user.create({
    data: {
      name: overrides.name ?? `Usuário ${seq}`,
      email: overrides.email ?? `user${seq}@teste.dev`,
      active: overrides.active ?? true,
      passwordHash,
      roleId: roleRow.id,
    },
  });
}

export function authCookie(app: App, userId: string) {
  return `balcao_token=${app.jwt.sign({ sub: userId })}`;
}

export async function loginAs(app: App, role: RoleName) {
  const user = await createUser(role);
  return { user, cookie: authCookie(app, user.id) };
}
