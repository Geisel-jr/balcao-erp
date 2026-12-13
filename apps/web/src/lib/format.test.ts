import { describe, expect, it } from 'vitest';
import {
  formatMoney,
  formatQty,
  parseMoneyInput,
  formatDate,
  formatPct,
  toInputDate,
} from './format';

const nb = (s: string) => s.replace(/ /g, '\u00a0');

describe('formatação pt-BR', () => {
  it('formata centavos como reais', () => {
    expect(formatMoney(123456)).toBe(nb('R$ 1.234,56'));
    expect(formatMoney(5)).toBe(nb('R$ 0,05'));
    expect(formatMoney(-1500)).toBe(nb('-R$ 15,00'));
  });

  it('interpreta valores digitados no padrão brasileiro', () => {
    expect(parseMoneyInput('1.234,56')).toBe(123456);
    expect(parseMoneyInput('12,5')).toBe(1250);
    expect(parseMoneyInput('12')).toBe(1200);
    expect(parseMoneyInput('R$ 0,99')).toBe(99);
    expect(parseMoneyInput('')).toBeNull();
    expect(parseMoneyInput('abc')).toBeNull();
    expect(parseMoneyInput('1,234')).toBeNull();
  });

  it('quantidade com separador de milhar', () => {
    expect(formatQty(12500)).toBe('12.500');
  });

  it('data no fuso da loja', () => {
    expect(formatDate('2026-12-13T01:30:00Z')).toBe('12/12/2026');
    expect(toInputDate(new Date('2026-12-13T01:30:00Z'))).toBe('2026-12-12');
  });

  it('percentual com uma casa', () => {
    expect(formatPct(0.4372)).toBe(nb('43,7 %'));
  });
});
