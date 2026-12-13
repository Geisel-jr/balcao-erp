import type { ReactNode } from 'react';

/**
 * Caixa de dica dos gráficos, com largura fixa e título truncado. Se a largura
 * dependesse do conteúdo ou do espaço até a borda, cada ponto sob o mouse mudaria o
 * tamanho da caixa e o Recharts teria de medi-la e reposicioná-la a cada quadro
 * (perto da borda isso vira um ciclo de redimensionamento).
 */
export const TOOLTIP_BOX =
  'w-60 border border-line bg-plane px-3 py-2 text-[13px] whitespace-nowrap shadow-[0_8px_24px_-8px_rgb(21_23_28/0.3)]';

export function TooltipBox({ title, rows }: { title: ReactNode; rows: [ReactNode, ReactNode][] }) {
  return (
    <div className={TOOLTIP_BOX}>
      <div className="truncate font-semibold">{title}</div>
      {rows.map(([k, v], i) => (
        <div key={i} className="num mt-1 flex justify-between gap-6">
          <span className="text-ink-3">{k}</span>
          <span className="font-semibold">{v}</span>
        </div>
      ))}
    </div>
  );
}
