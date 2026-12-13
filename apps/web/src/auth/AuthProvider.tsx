import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, api, setUnauthorizedHandler } from '../lib/api';
import type { PermissionKey, SessionUser } from '../lib/types';

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  /** A sessão acabou porque a pessoa clicou em Sair (e não por expirar). */
  signedOut: boolean;
  can: (...keys: PermissionKey[]) => boolean;
  login: (email: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ME = ['auth', 'me'] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);
  const me = useQuery({
    queryKey: ME,
    queryFn: async () => {
      try {
        return (await api<{ user: SessionUser }>('/auth/me')).user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    setUnauthorizedHandler(() => {
      qc.setQueryData(ME, null);
    });
  }, [qc]);

  const user = me.data ?? null;
  const permissions = useMemo(() => new Set(user?.permissions ?? []), [user]);
  const can = useCallback(
    (...keys: PermissionKey[]) => keys.some((k) => permissions.has(k)),
    [permissions],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const { user: u } = await api<{ user: SessionUser }>('/auth/login', {
        method: 'POST',
        json: { email, password },
      });
      setSignedOut(false);
      qc.setQueryData(ME, u);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
      return u;
    },
    [qc],
  );

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setSignedOut(true);
    qc.setQueryData(ME, null);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
  }, [qc]);

  return (
    <AuthContext.Provider value={{ user, loading: me.isPending, signedOut, can, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
