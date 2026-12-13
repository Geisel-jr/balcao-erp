import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Wordmark } from '../components/layout/Brand';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/Field';
import { errorMessage } from '../lib/api';
import { canVisit, homeFor } from '../lib/nav';

const DEMO = [
  { role: 'Administrador', email: 'admin@balcao.dev', note: 'tudo, inclusive usuários e perfis' },
  { role: 'Gerente', email: 'gerente@balcao.dev', note: 'painel, relatórios, cancelamentos' },
  { role: 'Vendedor', email: 'vendedor@balcao.dev', note: 'caixa e as próprias vendas' },
  { role: 'Estoquista', email: 'estoque@balcao.dev', note: 'produtos, entradas e ajustes' },
];
const DEMO_PASSWORD = 'balcao123';

/** Escada de estoque em blocos: cada degrau é um movimento. */
function StaircaseArt() {
  const steps = [3, 5, 4, 7, 6, 9, 8, 11, 10, 13];
  return (
    <svg viewBox="0 0 400 300" className="h-auto w-full" aria-hidden>
      {steps.map((h, i) => (
        <rect
          key={i}
          x={i * 40}
          y={300 - h * 20}
          width={38}
          height={h * 20}
          fill={i % 2 ? 'rgb(255 255 255 / 0.14)' : 'rgb(255 255 255 / 0.22)'}
        />
      ))}
      <path
        d={steps.reduce(
          (d, h, i) =>
            `${d}${i === 0 ? 'M' : 'L'}${i * 40} ${300 - h * 20} L${i * 40 + 40} ${300 - h * 20} `,
          '',
        )}
        fill="none"
        stroke="#fff"
        strokeWidth={3}
      />
      <rect x={360 - 4} y={300 - 13 * 20 - 24} width={28} height={28} fill="var(--color-sol)" />
    </svg>
  );
}

export default function LoginPage() {
  const { user, login, can } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const destination = (allowed: (k: Parameters<typeof can>[0]) => boolean) => {
    const next = params.get('next');
    return next?.startsWith('/') && !next.startsWith('//') && canVisit(next, allowed)
      ? next
      : homeFor(allowed);
  };

  if (user) return <Navigate to={destination(can)} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const u = await login(email, password);
      const set = new Set(u.permissions);
      navigate(
        destination((k) => set.has(k)),
        { replace: true },
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(420px,1fr)]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-ultra p-12 text-white lg:flex">
        <Wordmark className="text-white" />
        <div className="max-w-xl">
          <p className="condensed text-[56px] leading-[0.95] font-bold tracking-[-0.02em]">
            Cada unidade que sai do balcão tem motivo, autor e saldo.
          </p>
          <p className="mt-6 max-w-md text-lg text-rail-ink">
            Estoque, caixa e relatórios para o comércio do bairro, com o histórico de movimentações
            que não se apaga.
          </p>
        </div>
        <div className="-mx-12 -mb-12 mt-10 max-w-[560px]">
          <StaircaseArt />
        </div>
      </section>

      <section className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Wordmark className="mb-10 text-ink lg:hidden" />
          <h1 className="text-[28px] font-semibold tracking-[-0.015em]">Entrar</h1>
          <p className="mt-1 text-sm text-ink-3">Use seu e-mail de acesso à loja.</p>

          <form onSubmit={submit} className="mt-8 flex flex-col gap-4" noValidate>
            <TextField
              label="E-mail"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
            <TextField
              label="Senha"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && (
              <p role="alert" className="bg-verm-50 px-3 py-2 text-sm text-verm">
                {error}
              </p>
            )}
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={busy}
              className="mt-2 w-full"
            >
              Entrar
            </Button>
          </form>

          <div className="mt-10 border-t border-line pt-6">
            <h2 className="text-sm font-semibold">Contas de demonstração</h2>
            <p className="mt-1 text-[13px] text-ink-3">
              Dados fictícios de um mercadinho. Senha{' '}
              <code className="num bg-paper px-1 font-semibold text-ink">{DEMO_PASSWORD}</code> para
              todas.
            </p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {DEMO.map((d) => (
                <li key={d.email}>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(d.email);
                      setPassword(DEMO_PASSWORD);
                      setError(undefined);
                    }}
                    className="group flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-wash"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{d.role}</span>
                      <span className="block truncate text-[13px] text-ink-3">{d.note}</span>
                    </span>
                    <ArrowRight
                      className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ultra-600"
                      aria-hidden
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
