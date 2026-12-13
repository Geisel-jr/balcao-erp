export const STORE_TZ = 'America/Sao_Paulo';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const integer = new Intl.NumberFormat('pt-BR');
const percent = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});
const dateFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: STORE_TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: STORE_TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: STORE_TZ,
  hour: '2-digit',
  minute: '2-digit',
});
const isoFmt = new Intl.DateTimeFormat('en-CA', { timeZone: STORE_TZ });

export const formatMoney = (cents: number) => money.format(cents / 100);
export const formatQty = (n: number) => integer.format(n);
export const formatPct = (ratio: number) => `${percent.format(ratio * 100)}\u00a0%`;
export const formatDate = (d: string | Date) => dateFmt.format(new Date(d));
export const formatDateTime = (d: string | Date) =>
  dateTimeFmt.format(new Date(d)).replace(',', '');
export const formatTime = (d: string | Date) => timeFmt.format(new Date(d));

/** YYYY-MM-DD no calendário da loja. */
export const toInputDate = (d: Date) => isoFmt.format(d);

export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-05" → "05/12" */
export const shortDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Início/fim de um dia do calendário da loja (UTC−3) em ISO, para filtros de data/hora. */
export const dayStartIso = (iso: string) => new Date(`${iso}T00:00:00-03:00`).toISOString();
export const dayEndIso = (iso: string) => new Date(`${iso}T23:59:59.999-03:00`).toISOString();

/**
 * Interpreta valor monetário digitado no padrão brasileiro ("1.234,56", "12,5", "R$ 9").
 * Devolve centavos, ou null quando não é um valor válido.
 */
export function parseMoneyInput(raw: string): number | null {
  const text = raw.replace(/R\$/i, '').replace(/\s/g, '');
  if (!text) return null;
  const match = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const reais = Number(match[1]!.replaceAll('.', ''));
  const cents = Number((match[2] ?? '').padEnd(2, '0'));
  return reais * 100 + cents;
}

/** Centavos → texto editável "1234,56". */
export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export const PAYMENT_LABELS: Record<string, string> = {
  PIX: 'Pix',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  CASH: 'Dinheiro',
};

export const plural = (n: number, one: string, many: string) =>
  `${formatQty(n)} ${n === 1 ? one : many}`;
