/** "3*7891234567890" ou "3 x leite" → quantidade 3 daquele código/termo. */
export function parseEntry(raw: string) {
  const m = /^(\d{1,4})\s*[*xX]\s*(.+)$/.exec(raw.trim());
  return m ? { qty: Number(m[1]), code: m[2]!.trim() } : { qty: 1, code: raw.trim() };
}

const BARCODE = /^\d{8,14}$/;

export type EntryResolution<T> =
  { kind: 'none' } | { kind: 'pick'; item: T } | { kind: 'lookup'; code: string };

/**
 * Decide o que o Enter do caixa faz. Só usa o item destacado da lista quando a lista
 * corresponde exatamente ao texto atual e já terminou de carregar; senão consulta o
 * código exato. Assim, digitar rápido nunca adiciona o produto de uma busca antiga.
 */
export function resolveEntry<T>(input: {
  code: string;
  searchedTerm: string;
  fetching: boolean;
  results: T[];
  highlight: number;
}): EntryResolution<T> {
  const { code, searchedTerm, fetching, results, highlight } = input;
  if (!code) return { kind: 'none' };
  const item = results[highlight];
  if (item && !BARCODE.test(code) && searchedTerm === code && !fetching)
    return { kind: 'pick', item };
  return { kind: 'lookup', code };
}
