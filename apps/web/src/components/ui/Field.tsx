import { clsx } from 'clsx';
import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

const control =
  'rounded-xs border bg-plane px-3 text-sm text-ink placeholder:text-ink-3 transition-colors outline-none ' +
  'border-line-strong hover:border-ink-3 focus:border-ultra-600 focus:ring-2 focus:ring-ultra-600/25 ' +
  'disabled:bg-wash disabled:text-ink-3 aria-[invalid=true]:border-verm aria-[invalid=true]:ring-verm/20';

interface FieldShellProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: (props: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}

export function FieldShell({ label, hint, error, required, className, children }: FieldShellProps) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink-2">
        {label}
        {required && (
          <span className="text-verm" aria-hidden>
            {' '}
            *
          </span>
        )}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={`${id}-err`} className="text-[13px] text-verm" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type Common = { label: string; hint?: ReactNode; error?: string; wrapperClassName?: string };

export function TextField({
  label,
  hint,
  error,
  wrapperClassName,
  className,
  required,
  ...rest
}: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          required={required}
          className={clsx(control, 'h-10 w-full', className)}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  wrapperClassName,
  className,
  required,
  children,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          required={required}
          className={clsx(control, 'h-10 w-full pr-8', className)}
          {...rest}
        >
          {children}
        </select>
      )}
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  wrapperClassName,
  className,
  required,
  ...rest
}: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          required={required}
          className={clsx(control, 'min-h-20 w-full py-2', className)}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

/** Quem chama já definiu uma largura (w-…)? */
const hasWidth = (c?: string) => /(^|\s)w-/.test(c ?? '');

/** Controles soltos (filtros de barra), sem rótulo visível. */
export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(control, 'h-9', !hasWidth(className) && 'w-full', className)}
      {...rest}
    />
  );
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        control,
        'h-9 pr-8',
        hasWidth(className) ? 'max-sm:w-full' : 'w-full',
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Checkbox({
  label,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label
      className={clsx(
        'inline-flex cursor-pointer items-center gap-2 text-sm text-ink-2 select-none',
        className,
      )}
    >
      <input type="checkbox" className="size-4 rounded-xs border-line-strong" {...rest} />
      {label}
    </label>
  );
}
