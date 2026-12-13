import { clsx } from 'clsx';

/** Marca: quadrado amarelo (o "agora") sobre o balcão (barra branca). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={clsx('shrink-0', className)} aria-hidden>
      <rect width="32" height="32" fill="var(--color-ultra-deep)" />
      <rect x="6" y="18" width="20" height="6" fill="#fff" />
      <rect x="6" y="8" width="8" height="8" fill="var(--color-sol)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2.5', className)}>
      <BrandMark className="size-8" />
      <span className="condensed text-[22px] leading-none font-bold tracking-[-0.01em]">
        Balcão
      </span>
    </span>
  );
}
