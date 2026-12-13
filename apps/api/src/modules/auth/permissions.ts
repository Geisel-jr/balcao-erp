/** Catálogo de permissões. Os perfis são dados no banco; isto é só o vocabulário. */
export const PERMISSIONS = {
  'products:read': { group: 'Catálogo', label: 'Ver produtos, categorias e fornecedores' },
  'products:write': {
    group: 'Catálogo',
    label: 'Cadastrar e editar produtos, categorias e fornecedores',
  },
  'stock:read': { group: 'Estoque', label: 'Ver saldos e movimentações' },
  'stock:adjust': { group: 'Estoque', label: 'Ajustar estoque e registrar perdas' },
  'purchases:read': { group: 'Estoque', label: 'Ver entradas de mercadoria' },
  'purchases:create': { group: 'Estoque', label: 'Lançar entradas de mercadoria' },
  'sales:create': { group: 'Vendas', label: 'Vender no PDV' },
  'sales:read': { group: 'Vendas', label: 'Ver as próprias vendas' },
  'sales:read_all': { group: 'Vendas', label: 'Ver vendas de todos os vendedores' },
  'sales:cancel': { group: 'Vendas', label: 'Cancelar vendas' },
  'reports:read': { group: 'Gestão', label: 'Ver painel e relatórios' },
  'audit:read': { group: 'Gestão', label: 'Ver trilha de auditoria' },
  'users:manage': { group: 'Administração', label: 'Gerenciar usuários e perfis de acesso' },
} as const satisfies Record<string, { group: string; label: string }>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

export const isPermissionKey = (key: string): key is PermissionKey => key in PERMISSIONS;
