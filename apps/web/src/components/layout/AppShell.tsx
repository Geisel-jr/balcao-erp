import { Menu, X } from 'lucide-react';
import { toast } from 'sonner';
import { Suspense, useEffect, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import { Wordmark } from './Brand';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <Sidebar />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ultra px-4 text-white lg:hidden">
        <Wordmark />
        <button
          type="button"
          onClick={() => {
            // Avisos pendentes cobririam o rodapé do menu (onde fica o Sair).
            toast.dismiss();
            setOpen(true);
          }}
          className="grid size-10 place-items-center"
          aria-label="Abrir menu"
          aria-expanded={open}
        >
          <Menu className="size-6" />
        </button>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            className="absolute inset-0 bg-ink/50"
            aria-label="Fechar menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[min(86vw,300px)] animate-[slide-in_200ms_var(--ease-out-expo)]">
            <Sidebar onNavigate={() => setOpen(false)} />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 grid size-10 place-items-center text-white"
              aria-label="Fechar menu"
            >
              <X className="size-6" />
            </button>
          </div>
        </div>
      )}

      <main className="min-w-0">
        {/* Página nova começa no topo; trocar filtros ou abas (query string) não rola a tela. */}
        <ScrollRestoration getKey={(location) => location.pathname} />
        <Suspense fallback={<div className="p-8 text-sm text-ink-3">Carregando…</div>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
