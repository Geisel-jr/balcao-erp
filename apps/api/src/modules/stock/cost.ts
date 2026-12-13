/**
 * Custo médio ponderado após uma entrada, em centavos inteiros (arredonda meio para cima).
 * Sem saldo anterior, o custo passa a ser o da própria entrada.
 */
export function weightedAverageCost(
  currentQty: number,
  currentCostCents: number,
  inQty: number,
  inCostCents: number,
): number {
  if (currentQty <= 0) return inCostCents;
  return Math.round((currentQty * currentCostCents + inQty * inCostCents) / (currentQty + inQty));
}
