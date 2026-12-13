import type { ReactNode } from 'react';

export function TooltipBox({ title, rows }: { title: ReactNode; rows: [ReactNode, ReactNode][] }) {
  return (
    <div className="min-w-44 border border-line bg-plane px-3 py-2 text-[13px] shadow-[0_8px_24px_-8px_rgb(21_23_28/0.3)]">
      <div className="font-semibold">{title}</div>
      {rows.map(([k, v], i) => (
        <div key={i} className="num mt-1 flex justify-between gap-6">
          <span className="text-ink-3">{k}</span>
          <span className="font-semibold">{v}</span>
        </div>
      ))}
    </div>
  );
}
