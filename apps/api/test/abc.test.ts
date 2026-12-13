import { describe, expect, it } from 'vitest';
import { classifyAbc } from '../src/modules/reports/abc.js';

const rows = (values: number[]) => values.map((v, i) => ({ productId: `p${i}`, revenueCents: v }));

describe('curva ABC', () => {
  it('classifica pela participação acumulada antes do item (80% / 95%)', () => {
    const result = classifyAbc(rows([10, 50, 4, 30, 6]));
    expect(result.map((r) => r.revenueCents)).toEqual([50, 30, 10, 6, 4]);
    expect(result.map((r) => r.class)).toEqual(['A', 'A', 'B', 'B', 'C']);
  });

  it('calcula participação e acumulado', () => {
    const [first, second] = classifyAbc(rows([75, 25]));
    expect(first).toMatchObject({ share: 0.75, cumulativeShare: 0.75, class: 'A' });
    expect(second).toMatchObject({ share: 0.25, cumulativeShare: 1, class: 'A' });
  });

  it('sem faturamento tudo é C', () => {
    expect(classifyAbc(rows([0, 0])).map((r) => r.class)).toEqual(['C', 'C']);
  });

  it('lista vazia', () => expect(classifyAbc([])).toEqual([]));
});
