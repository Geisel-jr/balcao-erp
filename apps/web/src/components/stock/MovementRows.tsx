import { Link } from 'react-router';
import { formatDateTime, formatMoney, formatQty } from '../../lib/format';
import type { Movement } from '../../lib/types';
import { MovementLabel } from '../ui/MovementGlyph';
import { Td, Tr } from '../ui/Table';

export function MovementRow({ m, showProduct }: { m: Movement; showProduct?: boolean }) {
  return (
    <Tr>
      <Td className="num whitespace-nowrap text-ink-2">{formatDateTime(m.createdAt)}</Td>
      {showProduct && (
        <Td>
          <Link to={`/produtos/${m.product.id}`} className="font-medium hover:underline">
            {m.product.name}
          </Link>
          <div className="num text-[12.5px] text-ink-3">{m.product.sku}</div>
        </Td>
      )}
      <Td>
        <MovementLabel type={m.type} />
      </Td>
      <Td className="whitespace-nowrap">
        {m.sale ? (
          <Link to={`/vendas/${m.sale.id}`} className="num text-ultra-600 hover:underline">
            Venda #{m.sale.number}
          </Link>
        ) : m.purchase ? (
          <Link to={`/entradas/${m.purchase.id}`} className="num text-ultra-600 hover:underline">
            Entrada #{m.purchase.number}
          </Link>
        ) : (
          <span className="text-ink-3">Manual</span>
        )}
      </Td>
      <Td align="right" className={m.quantity > 0 ? 'font-semibold text-mata' : 'font-semibold'}>
        {m.quantity > 0 ? `+${formatQty(m.quantity)}` : `−${formatQty(-m.quantity)}`}
      </Td>
      <Td align="right" className="font-medium">
        {formatQty(m.balanceAfter)}
      </Td>
      <Td align="right" className="text-ink-2">
        {m.unitCostCents !== null ? formatMoney(m.unitCostCents) : '—'}
      </Td>
      <Td className="whitespace-nowrap text-ink-2">{m.user.name}</Td>
      <Td className="max-w-64 truncate text-ink-3" title={m.note ?? undefined}>
        {m.note ?? ''}
      </Td>
    </Tr>
  );
}
