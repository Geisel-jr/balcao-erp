import { ShieldOff } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { BrandMark } from '../components/layout/Brand';
import { EmptyState } from '../components/ui/States';
import { homeFor } from '../lib/nav';
import type { PermissionKey } from '../lib/types';
import { useAuth } from './AuthProvider';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, signedOut } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <BrandMark className="size-10 animate-pulse" />
      </div>
    );
  }
  if (!user) {
    // Quem saiu por vontade própria volta ao login limpo; sessão expirada volta para onde estava.
    const next = signedOut
      ? ''
      : `?next=${encodeURIComponent(location.pathname + location.search)}`;
    return <Navigate to={`/login${next}`} replace />;
  }
  return <>{children}</>;
}

export function Guard({ any }: { any: PermissionKey[] }) {
  const { can } = useAuth();
  if (!can(...any)) {
    return (
      <div className="px-8 py-16">
        <EmptyState icon={ShieldOff} title="Seu perfil não tem acesso a esta tela">
          Peça a um administrador para liberar a permissão, se precisar dela no seu trabalho.
        </EmptyState>
      </div>
    );
  }
  return <Outlet />;
}

export function HomeRedirect() {
  const { can } = useAuth();
  return <Navigate to={homeFor(can)} replace />;
}
