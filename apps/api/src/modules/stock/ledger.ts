import type { MovementType } from '../../generated/prisma/enums.js';
import { insufficientStock, notFound } from '../../lib/errors.js';
import type { Tx } from '../../lib/prisma.js';
import { weightedAverageCost } from './cost.js';

export const INBOUND_TYPES: ReadonlySet<MovementType> = new Set([
  'PURCHASE',
  'SALE_CANCEL',
  'ADJUSTMENT_IN',
]);

/** Tipos cujo custo informado entra no custo médio do produto. */
const COST_AFFECTING: ReadonlySet<MovementType> = new Set(['PURCHASE', 'ADJUSTMENT_IN']);

export interface LockedProduct {
  id: string;
  name: string;
  active: boolean;
  stock_qty: number;
  cost_cents: number;
  price_cents: number;
}

/**
 * Trava as linhas dos produtos até o fim da transação (SELECT … FOR UPDATE).
 * Sempre na mesma ordem (por id) para que duas transações nunca se bloqueiem em ciclo.
 */
export async function lockProducts(tx: Tx, ids: string[]): Promise<Map<string, LockedProduct>> {
  const sorted = [...new Set(ids)].sort();
  const rows = await tx.$queryRaw<LockedProduct[]>`
    SELECT id, name, active, stock_qty, cost_cents, price_cents
    FROM products
    WHERE id = ANY(${sorted}::uuid[])
    ORDER BY id
    FOR UPDATE`;
  return new Map(rows.map((r) => [r.id, r]));
}

export interface MovementInput {
  productId: string;
  type: MovementType;
  /** Sempre positiva; o sinal vem do tipo. */
  quantity: number;
  unitCostCents?: number;
  userId: string;
  note?: string | null;
  purchaseId?: string;
  saleId?: string;
  /** Só para carga de dados históricos (seed). */
  at?: Date;
}

/**
 * Única porta de entrada para mudar saldo: trava o produto, valida o saldo,
 * atualiza saldo/custo e grava o movimento com o saldo resultante.
 */
export async function applyMovement(tx: Tx, input: MovementInput) {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new RangeError('quantity deve ser inteiro positivo');
  }
  const product = (await lockProducts(tx, [input.productId])).get(input.productId);
  if (!product) throw notFound('Produto não encontrado.');

  const signed = INBOUND_TYPES.has(input.type) ? input.quantity : -input.quantity;
  const balanceAfter = product.stock_qty + signed;
  if (balanceAfter < 0) {
    throw insufficientStock([
      {
        productId: product.id,
        name: product.name,
        available: product.stock_qty,
        requested: input.quantity,
      },
    ]);
  }

  const costCents =
    COST_AFFECTING.has(input.type) && input.unitCostCents !== undefined
      ? weightedAverageCost(
          product.stock_qty,
          product.cost_cents,
          input.quantity,
          input.unitCostCents,
        )
      : product.cost_cents;

  await tx.product.update({
    where: { id: product.id },
    data: { stockQty: balanceAfter, costCents },
  });

  return tx.stockMovement.create({
    data: {
      productId: product.id,
      type: input.type,
      quantity: signed,
      unitCostCents: input.unitCostCents ?? product.cost_cents,
      balanceAfter,
      note: input.note ?? null,
      userId: input.userId,
      purchaseId: input.purchaseId,
      saleId: input.saleId,
      ...(input.at && { createdAt: input.at }),
    },
  });
}
