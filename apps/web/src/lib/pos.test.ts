import { describe, expect, it } from 'vitest';
import { parseEntry, resolveEntry } from './pos';

describe('entrada do caixa', () => {
  it('lê o multiplicador "6*código"', () => {
    expect(parseEntry('6*7891234567895')).toEqual({ qty: 6, code: '7891234567895' });
    expect(parseEntry('2 x leite')).toEqual({ qty: 2, code: 'leite' });
    expect(parseEntry('leite')).toEqual({ qty: 1, code: 'leite' });
  });

  const results = [{ id: 'cola' }, { id: 'guarana' }];

  it('usa o item destacado quando a lista é da busca atual', () => {
    expect(
      resolveEntry({
        code: 'refri',
        searchedTerm: 'refri',
        fetching: false,
        results,
        highlight: 1,
      }),
    ).toEqual({
      kind: 'pick',
      item: { id: 'guarana' },
    });
  });

  it('não usa resultados de uma busca anterior (digitação mais rápida que a busca)', () => {
    expect(
      resolveEntry({
        code: 'BEB-003',
        searchedTerm: 'BEB-',
        fetching: false,
        results,
        highlight: 0,
      }),
    ).toEqual({
      kind: 'lookup',
      code: 'BEB-003',
    });
  });

  it('não usa resultados enquanto a busca está em andamento', () => {
    expect(
      resolveEntry({ code: 'refri', searchedTerm: 'refri', fetching: true, results, highlight: 0 }),
    ).toEqual({
      kind: 'lookup',
      code: 'refri',
    });
  });

  it('código de barras vai direto para a consulta exata', () => {
    expect(
      resolveEntry({
        code: '7891234567895',
        searchedTerm: '7891234567895',
        fetching: false,
        results,
        highlight: 0,
      }),
    ).toEqual({ kind: 'lookup', code: '7891234567895' });
  });

  it('entrada vazia não faz nada', () => {
    expect(
      resolveEntry({ code: '', searchedTerm: '', fetching: false, results: [], highlight: 0 }),
    ).toEqual({
      kind: 'none',
    });
  });
});
