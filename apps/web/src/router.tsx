import { createBrowserRouter, type RouteObject } from 'react-router';
import { Guard, HomeRedirect, RequireAuth } from './auth/guards';
import { AppShell } from './components/layout/AppShell';
import type { PermissionKey } from './lib/types';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';

type PageModule = { default: React.ComponentType };
const page = (load: () => Promise<PageModule>) => async () => ({
  Component: (await load()).default,
});

const guarded = (any: PermissionKey[], children: RouteObject[]): RouteObject => ({
  element: <Guard any={any} />,
  children,
});

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomeRedirect /> },
      guarded(
        ['reports:read'],
        [
          { path: 'painel', lazy: page(() => import('./pages/dashboard/DashboardPage')) },
          { path: 'relatorios', lazy: page(() => import('./pages/reports/ReportsPage')) },
        ],
      ),
      guarded(['sales:create'], [{ path: 'pdv', lazy: page(() => import('./pages/pos/PosPage')) }]),
      guarded(
        ['sales:read', 'sales:read_all'],
        [
          { path: 'vendas', lazy: page(() => import('./pages/sales/SalesPage')) },
          { path: 'vendas/:id', lazy: page(() => import('./pages/sales/SaleDetailPage')) },
        ],
      ),
      guarded(
        ['products:read'],
        [
          { path: 'produtos', lazy: page(() => import('./pages/products/ProductsPage')) },
          { path: 'produtos/:id', lazy: page(() => import('./pages/products/ProductDetailPage')) },
          { path: 'categorias', lazy: page(() => import('./pages/catalog/CategoriesPage')) },
        ],
      ),
      guarded(
        ['products:read', 'purchases:read'],
        [{ path: 'fornecedores', lazy: page(() => import('./pages/catalog/SuppliersPage')) }],
      ),
      guarded(
        ['stock:read'],
        [{ path: 'movimentacoes', lazy: page(() => import('./pages/stock/MovementsPage')) }],
      ),
      guarded(
        ['purchases:read'],
        [
          { path: 'entradas', lazy: page(() => import('./pages/purchases/PurchasesPage')) },
          {
            path: 'entradas/:id',
            lazy: page(() => import('./pages/purchases/PurchaseDetailPage')),
          },
        ],
      ),
      guarded(
        ['purchases:create'],
        [{ path: 'entradas/nova', lazy: page(() => import('./pages/purchases/NewPurchasePage')) }],
      ),
      guarded(
        ['audit:read'],
        [{ path: 'auditoria', lazy: page(() => import('./pages/admin/AuditPage')) }],
      ),
      guarded(
        ['users:manage'],
        [
          { path: 'usuarios', lazy: page(() => import('./pages/admin/UsersPage')) },
          { path: 'perfis', lazy: page(() => import('./pages/admin/RolesPage')) },
        ],
      ),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
