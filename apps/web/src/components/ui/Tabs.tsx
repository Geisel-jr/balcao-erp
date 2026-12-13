import { clsx } from 'clsx';
import { useRef, type KeyboardEvent } from 'react';

export function Tabs<K extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + tabs.length) % tabs.length;
    onChange(tabs[next]!.key);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
    >
      {tabs.map((t, i) => {
        const on = t.key === value;
        return (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)}
            onKeyDown={(e) => onKey(e, i)}
            className={clsx(
              'relative h-11 shrink-0 text-sm whitespace-nowrap transition-colors',
              on ? 'font-semibold text-ink' : 'text-ink-3 hover:text-ink',
            )}
          >
            {t.label}
            {on && <span className="absolute inset-x-0 -bottom-px h-[3px] bg-sol" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
