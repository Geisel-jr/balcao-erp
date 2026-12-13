import type { MovementType } from '../../lib/types';

export const MOVEMENT_META: Record<
  MovementType,
  { label: string; short: string; color: string; direction: 'in' | 'out' }
> = {
  PURCHASE: {
    label: 'Entrada de compra',
    short: 'Compra',
    color: 'var(--color-mov-in)',
    direction: 'in',
  },
  ADJUSTMENT_IN: {
    label: 'Ajuste de entrada',
    short: 'Ajuste +',
    color: 'var(--color-mov-in)',
    direction: 'in',
  },
  SALE_CANCEL: {
    label: 'Estorno de venda',
    short: 'Estorno',
    color: 'var(--color-mov-in)',
    direction: 'in',
  },
  SALE: { label: 'Venda', short: 'Venda', color: 'var(--color-mov-sale)', direction: 'out' },
  ADJUSTMENT_OUT: {
    label: 'Ajuste de saída',
    short: 'Ajuste −',
    color: 'var(--color-mov-out)',
    direction: 'out',
  },
  LOSS: { label: 'Perda', short: 'Perda', color: 'var(--color-mov-out)', direction: 'out' },
};

/**
 * Glifos de movimento (gramática da arte concreta): a forma diz o tipo,
 * a cor diz a direção. Nunca só cor.
 */
export function GlyphShape({ type, size = 12 }: { type: MovementType; size?: number }) {
  const c = MOVEMENT_META[type].color;
  const s = size;
  switch (type) {
    case 'PURCHASE':
      return <rect x={-s / 2} y={-s / 2} width={s} height={s} fill={c} />;
    case 'ADJUSTMENT_IN':
      return (
        <rect
          x={-s / 2 + 1}
          y={-s / 2 + 1}
          width={s - 2}
          height={s - 2}
          fill="var(--color-plane)"
          stroke={c}
          strokeWidth={2}
        />
      );
    case 'SALE_CANCEL':
      return <circle r={s / 2 - 1} fill="var(--color-plane)" stroke={c} strokeWidth={2} />;
    case 'SALE':
      return <circle r={s / 2} fill={c} />;
    case 'ADJUSTMENT_OUT':
      return (
        <g>
          <rect
            x={-s / 2 + 1}
            y={-s / 2 + 1}
            width={s - 2}
            height={s - 2}
            fill="var(--color-plane)"
            stroke={c}
            strokeWidth={2}
          />
          <rect x={-s / 2} y={0} width={s} height={s / 2} fill={c} />
        </g>
      );
    case 'LOSS':
      return <path d={`M0 ${-s / 2} L${s / 2} ${s / 2} L${-s / 2} ${s / 2} Z`} fill={c} />;
  }
}

export function MovementGlyph({ type, size = 12 }: { type: MovementType; size?: number }) {
  return (
    <svg
      width={size + 2}
      height={size + 2}
      viewBox={`${-(size + 2) / 2} ${-(size + 2) / 2} ${size + 2} ${size + 2}`}
      aria-hidden
      className="shrink-0"
    >
      <GlyphShape type={type} size={size} />
    </svg>
  );
}

export function MovementLabel({ type }: { type: MovementType }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <MovementGlyph type={type} />
      {MOVEMENT_META[type].short}
    </span>
  );
}
