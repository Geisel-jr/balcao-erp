import { AlertTriangle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '../../lib/api';
import { Button } from './Button';

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-12 place-items-center bg-ultra-50 text-ultra-600">
        <Icon className="size-6" aria-hidden />
      </div>
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-ink-3">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-12 place-items-center bg-verm-50 text-verm">
        <AlertTriangle className="size-6" aria-hidden />
      </div>
      <p className="text-base font-semibold">Não foi possível carregar</p>
      <p className="mt-1 max-w-sm text-sm text-ink-3">{errorMessage(error)}</p>
      {onRetry && (
        <Button className="mt-5" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-xs bg-line ${className ?? ''}`} />;
}
