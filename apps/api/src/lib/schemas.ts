import { z } from 'zod';

export const idParams = z.object({ id: z.uuid('Identificador inválido') });

/** Texto opcional: string vazia vira null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const dateRangeQuery = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
