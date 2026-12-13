import { clsx } from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';

interface Props {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** "side" desliza da direita, para formulários longos. */
  variant?: 'center' | 'side';
  size?: 'sm' | 'md' | 'lg';
}

/** Diálogo nativo (<dialog>): foco preso, Esc fecha, aparece acima de tudo. */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'center',
  size = 'md',
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // Foco no que importa: [data-autofocus] ou o primeiro campo, nunca no botão fechar.
      requestAnimationFrame(() => {
        const target =
          el.querySelector<HTMLElement>('[data-autofocus]') ??
          el.querySelector<HTMLElement>(
            '[data-dialog-body] :is(input:not([type=hidden]):not([type=radio]):not([disabled]), select, textarea)',
          );
        target?.focus();
      });
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={clsx(
        'bg-plane text-ink shadow-[0_24px_64px_-16px_rgb(21_23_28/0.35)] backdrop:backdrop-blur-[1px] open:flex flex-col p-0',
        variant === 'side'
          ? 'ml-auto mr-0 h-dvh max-h-dvh w-full max-w-xl animate-[slide-in_220ms_var(--ease-out-expo)]'
          : clsx(
              'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] animate-[pop-in_180ms_var(--ease-out-expo)]',
              size === 'sm' && 'max-w-md',
              size === 'md' && 'max-w-xl',
              size === 'lg' && 'max-w-3xl',
            ),
      )}
    >
      <header className="flex items-start gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-tight">{title}</h2>
          {description && <p className="mt-1 text-sm text-ink-3">{description}</p>}
        </div>
        <IconButton label="Fechar" onClick={onClose} className="-mr-2 -mt-1">
          <X className="size-5" />
        </IconButton>
      </header>
      <div data-dialog-body className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {children}
      </div>
      {footer && (
        <footer className="flex justify-end gap-2 border-t border-line bg-wash px-6 py-3">
          {footer}
        </footer>
      )}
    </dialog>
  );
}
