import {
  ArrowDownToLine,
  BarChart3,
  Boxes,
  FileClock,
  LayoutDashboard,
  ListOrdered,
  Receipt,
  ScanBarcode,
  ShieldCheck,
  Tags,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { PermissionKey } from './types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  any: PermissionKey[];
}

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Operação',
    items: [
      { to: '/painel', label: 'Painel', icon: LayoutDashboard, any: ['reports:read'] },
      { to: '/pdv', label: 'Caixa (PDV)', icon: ScanBarcode, any: ['sales:create'] },
      { to: '/vendas', label: 'Vendas', icon: Receipt, any: ['sales:read', 'sales:read_all'] },
    ],
  },
  {
    group: 'Estoque',
    items: [
      { to: '/produtos', label: 'Produtos', icon: Boxes, any: ['products:read'] },
      { to: '/movimentacoes', label: 'Movimentações', icon: ListOrdered, any: ['stock:read'] },
      { to: '/entradas', label: 'Entradas', icon: ArrowDownToLine, any: ['purchases:read'] },
    ],
  },
  {
    group: 'Cadastros',
    items: [
      { to: '/categorias', label: 'Categorias', icon: Tags, any: ['products:read'] },
      {
        to: '/fornecedores',
        label: 'Fornecedores',
        icon: Truck,
        any: ['products:read', 'purchases:read'],
      },
    ],
  },
  {
    group: 'Gestão',
    items: [
      { to: '/relatorios', label: 'Relatórios', icon: BarChart3, any: ['reports:read'] },
      { to: '/auditoria', label: 'Auditoria', icon: FileClock, any: ['audit:read'] },
    ],
  },
  {
    group: 'Administração',
    items: [
      { to: '/usuarios', label: 'Usuários', icon: Users, any: ['users:manage'] },
      { to: '/perfis', label: 'Perfis de acesso', icon: ShieldCheck, any: ['users:manage'] },
    ],
  },
];

/** Primeira tela útil para o perfil. */
export function homeFor(can: (k: PermissionKey) => boolean) {
  for (const g of NAV) for (const item of g.items) if (item.any.some(can)) return item.to;
  return '/sem-acesso';
}

/** Caminho interno: começa com uma barra que não é seguida de outra barra nem de contrabarra. */
export const isInternalPath = (path: string) => /^\/(?![\\/])/.test(path);

/** O perfil pode abrir este caminho? (para não redirecionar para uma tela proibida) */
export function canVisit(path: string, can: (k: PermissionKey) => boolean) {
  for (const g of NAV)
    for (const item of g.items)
      if (path === item.to || path.startsWith(`${item.to}/`)) return item.any.some(can);
  return true;
}
