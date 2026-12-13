import { describe, expect, it } from 'vitest';
import { weightedAverageCost } from '../src/modules/stock/cost.js';

describe('custo médio ponderado', () => {
  it('média entre saldo atual e entrada', () => {
    expect(weightedAverageCost(10, 500, 10, 700)).toBe(600);
  });
  it('sem saldo, o custo é o da entrada', () => {
    expect(weightedAverageCost(0, 0, 5, 333)).toBe(333);
    expect(weightedAverageCost(0, 999, 5, 333)).toBe(333);
  });
  it('arredonda para o centavo mais próximo (meio para cima)', () => {
    expect(weightedAverageCost(3, 100, 1, 101)).toBe(100); // 100,25
    expect(weightedAverageCost(1, 100, 1, 101)).toBe(101); // 100,5
  });
  it('pondera pela quantidade', () => {
    expect(weightedAverageCost(90, 1000, 10, 2000)).toBe(1100);
  });
});
