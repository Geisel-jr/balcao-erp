import type { App } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { seedRbac, type RoleName } from '../src/modules/auth/seed-rbac.js';
import { applyMovement } from '../src/modules/stock/ledger.js';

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

let catSeq = 0;

/** Cria um produto; saldo inicial entra pelo livro-razão, como no sistema real. */
export async function makeProduct(
  overrides: Partial<{
    sku: string;
    name: string;
    priceCents: number;
    costCents: number;
    stockQty: number;
    minStock: number;
    active: boolean;
    categoryId: string;
  }> = {},
) {
  catSeq += 1;
  const { stockQty = 0, costCents = 0, categoryId, ...rest } = overrides;
  const category =
    categoryId ?? (await prisma.category.create({ data: { name: `Categoria ${catSeq}` } })).id;
  const product = await prisma.product.create({
    data: {
      sku: `SKU-${catSeq}`,
      name: `Produto ${catSeq}`,
      priceCents: 1000,
      ...rest,
      categoryId: category,
    },
  });
  if (stockQty > 0) {
    const admin = await createUser('ADMIN');
    await prisma.$transaction((tx) =>
      applyMovement(tx, {
        productId: product.id,
        type: 'ADJUSTMENT_IN',
        quantity: stockQty,
        unitCostCents: costCents,
        userId: admin.id,
        note: 'Saldo inicial (teste)',
      }),
    );
  }
  return prisma.product.findUniqueOrThrow({ where: { id: product.id } });
}

export async function ledgerSum(productId: string) {
  const agg = await prisma.stockMovement.aggregate({
    where: { productId },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}
