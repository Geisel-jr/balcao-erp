# ADR-0006: Monorepo TypeScript com Fastify, Prisma e React

## Status
Aceita · 2026-12-12

## Contexto
O projeto precisa demonstrar modelagem séria e um produto acabado, e rodar com um comando para quem avaliar.

## Decisão
- npm workspaces: `apps/api` e `apps/web`.
- **API**: Fastify 5 com validação Zod (que também gera o OpenAPI em `/api/docs`), Prisma 7 com driver adapter `pg`, PostgreSQL 17. Regras de negócio em serviços, rotas finas.
- **Web**: React 19, Vite, Tailwind CSS 4, TanStack Query, React Router, Recharts.
- **Testes**: Vitest. A API é testada contra PostgreSQL real (não mocks), porque as regras dependem de transações, travas e `CHECK`s.
- **Entrega**: `docker compose up` sobe banco, API (migra e popula se vazio) e web em nginx.

## Alternativas consideradas
- **Java/Spring + React**: muito pedido no mercado, mas dois ecossistemas e setup mais pesado para quem clona. Rejeitada.
- **Django com templates**: rápido de construir, mas o admin pronto esconderia a modelagem e o front seria menos expressivo. Rejeitada.
- **Next.js full-stack**: uma app só, mas mistura camadas que o projeto quer mostrar separadas. Rejeitada.

## Consequências
- Tipos são escritos dos dois lados (`apps/web/src/lib/types.ts` espelha as respostas). Gerar um client a partir do OpenAPI é uma evolução natural.
- Prisma 7 exige `prisma.config.ts` e não lê `.env` sozinho; o projeto carrega o arquivo explicitamente.
