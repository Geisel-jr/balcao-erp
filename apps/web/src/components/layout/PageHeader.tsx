import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="border-b border-line bg-plane">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 pt-6 pb-4 md:px-8">
        <div className="min-w-0">
          <h1 className="condensed text-[36px] leading-none font-bold tracking-[-0.02em]">
            {title}
          </h1>
          {description && <p className="mt-2 text-sm text-ink-3">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2 px-5 pb-4 md:px-8">{children}</div>
      )}
    </header>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`px-5 py-6 md:px-8 ${className ?? ''}`}>{children}</div>;
}

/** Plano de trabalho branco dividido por fios, sem sombra. */
export function Panel({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border border-line bg-plane ${className ?? ''}`}>
      {(title || actions) && (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2">
          {title && (
            <h2 className="condensed text-[18px] font-bold tracking-[-0.005em]">{title}</h2>
          )}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
