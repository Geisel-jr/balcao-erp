export type AbcClass = 'A' | 'B' | 'C';

/** Limites da curva ABC sobre a participação acumulada *antes* do item. */
export const ABC_LIMITS = { A: 0.8, B: 0.95 } as const;

/**
 * Ordena por faturamento e classifica: itens que começam dentro dos primeiros 80% do
 * faturamento são A, até 95% são B, o restante é C.
 */
export function classifyAbc<T extends { revenueCents: number }>(
  rows: T[],
): (T & { share: number; cumulativeShare: number; class: AbcClass })[] {
  const total = rows.reduce((sum, r) => sum + r.revenueCents, 0);
  let cumulative = 0;
  return [...rows]
    .sort((a, b) => b.revenueCents - a.revenueCents)
    .map((row) => {
      const before = total > 0 ? cumulative / total : 1;
      cumulative += row.revenueCents;
      const share = total > 0 ? row.revenueCents / total : 0;
      const cls: AbcClass =
        total === 0 ? 'C' : before < ABC_LIMITS.A ? 'A' : before < ABC_LIMITS.B ? 'B' : 'C';
      return { ...row, share, cumulativeShare: total > 0 ? cumulative / total : 0, class: cls };
    });
}
