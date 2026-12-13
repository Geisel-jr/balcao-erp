import { clsx } from 'clsx';
import { LogOut } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { NAV } from '../../lib/nav';
import { Wordmark } from './Brand';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, can, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const navRef = useRef<HTMLElement>(null);
  const [marker, setMarker] = useState<{ top: number; height: number } | null>(null);

  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(...i.any)) })).filter(
    (g) => g.items.length,
  );
  const visibleKey = groups.map((g) => g.items.map((i) => i.to).join()).join('|');

  // O quadrado amarelo desliza até o item ativo. Medido pela posição real na tela
  // (relativa ao menu, somando a rolagem) e medido de novo quando a fonte termina de
  // carregar ou o menu muda de tamanho: medir antes disso deixa o quadrado deslocado.
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const active = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!active) return setMarker(null);
      const top =
        active.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
      setMarker({ top, height: active.getBoundingClientRect().height });
    };
    measure();
    void document.fonts?.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [location.pathname, visibleKey]);

  return (
    <div className="flex h-full flex-col bg-ultra text-white">
      <div className="flex h-16 items-center px-5">
        <Wordmark />
      </div>

      <nav
        ref={navRef}
        aria-label="Principal"
        className="relative flex-1 overflow-y-auto px-3 pb-4"
      >
        {marker && (
          <span
            aria-hidden
            className="absolute left-[18px] z-10 size-[7px] bg-sol transition-[top] duration-200 ease-[var(--ease-out-expo)]"
            style={{ top: marker.top + marker.height / 2 - 3.5 }}
          />
        )}
        {groups.map((group) => (
          <div key={group.group} className="mt-5 first:mt-2">
            <p className="px-3 pb-1.5 text-[12px] font-semibold text-rail-ink">{group.group}</p>
            <ul>
              {group.items.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      clsx(
                        'flex h-9 items-center gap-3 rounded-xs pr-3 pl-7 text-[14px] transition-colors duration-150',
                        isActive
                          ? 'bg-ultra-deep font-semibold text-white'
                          : 'text-white/80 hover:bg-white/8 hover:text-white',
                      )
                    }
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {user && (
        <div className="flex items-center gap-3 border-t border-white/12 px-4 py-3">
          <div
            className="grid size-9 shrink-0 place-items-center bg-white/12 text-sm font-semibold"
            aria-hidden
          >
            {user.name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-[12.5px] text-rail-ink">{user.role.label}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
            className="grid size-9 place-items-center rounded-xs text-rail-ink transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="size-[18px]" />
          </button>
        </div>
      )}
    </div>
  );
}
