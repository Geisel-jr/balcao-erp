import { z } from 'zod';

export const STORE_TZ = 'America/Sao_Paulo';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');

export const todayInStore = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: STORE_TZ }).format(now);

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** Período em dias do calendário da loja. Padrão: últimos 30 dias, incluindo hoje. */
export const rangeQuery = z
  .object({ from: isoDate.optional(), to: isoDate.optional() })
  .transform(({ from, to }) => {
    const end = to ?? todayInStore();
    return { from: from ?? addDays(end, -29), to: end };
  })
  .refine((r) => r.from <= r.to, {
    message: 'A data inicial deve ser anterior à final',
    path: ['from'],
  })
  .refine((r) => daysBetween(r.from, r.to) <= 731, {
    message: 'Período máximo de 2 anos',
    path: ['from'],
  });

export type DateRange = z.infer<typeof rangeQuery>;

export const formatQuery = z.object({ format: z.enum(['json', 'csv']).default('json') });
