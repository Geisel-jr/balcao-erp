import { z } from 'zod';
import { optionalText } from '../../lib/schemas.js';

export const UNITS = ['UN', 'CX', 'PCT', 'FD', 'DZ', 'KIT', 'PAR'] as const;

export const productBody = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(1)
    .max(40)
    .regex(/^[A-Z0-9._-]+$/, 'Use letras, números, ponto, hífen ou sublinhado'),
  barcode: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v || null)
    .refine(
      (v) => v === null || /^\d{8,14}$/.test(v),
      'O código de barras deve ter de 8 a 14 dígitos',
    ),
  name: z.string().trim().min(2).max(160),
  description: optionalText(2000),
  unit: z.enum(UNITS).default('UN'),
  categoryId: z.uuid('Selecione uma categoria'),
  supplierId: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  priceCents: z.number().int().min(0).max(100_000_000),
  minStock: z.number().int().min(0).max(1_000_000).default(0),
  active: z.boolean().default(true),
});

export type ProductInput = z.infer<typeof productBody>;

export const productCreateBody = productBody.extend({
  initialStock: z.number().int().min(0).max(1_000_000).default(0),
  initialCostCents: z.number().int().min(0).max(100_000_000).default(0),
});

export type ProductCreateInput = z.infer<typeof productCreateBody>;

export const productListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.uuid().optional(),
  supplierId: z.uuid().optional(),
  lowStock: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  active: z.enum(['true', 'false', 'all']).default('true'),
  sort: z.enum(['name', 'sku', 'stockQty', 'priceCents', 'updatedAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
