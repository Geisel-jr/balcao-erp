export type CsvCell = string | number | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;
/** Número no formato pt-BR ("-1,50", "-3"): é dado, não fórmula. */
const PT_NUMBER = /^-?\d+(,\d+)?$/;

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  // Evita que o Excel interprete texto como fórmula (injeção de CSV).
  const text = FORMULA_START.test(value) && !PT_NUMBER.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** CSV no formato que o Excel em português abre direto: BOM UTF-8, `;` e CRLF. */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(cell).join(';'));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

export const pct = (ratio: number) => (ratio * 100).toFixed(2).replace('.', ',');
