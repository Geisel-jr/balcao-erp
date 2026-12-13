# Balcão — Mini-ERP de Estoque e Vendas · Documento de Design

> Data: 2026-12-12 · Status: aprovado

## 1. Intenção

Projeto de portfólio que demonstra a construção de um sistema de gestão real para
pequenos comércios (mercearias, lojas de material, papelarias) — o tipo de software
pelo qual esses negócios pagam mensalidades caras. O avaliador (recrutador ou
dev sênior) deve sair convencido de três coisas:

1. **Modelagem de dados séria** — integridade garantida pelo banco, não só pela aplicação.
2. **Regras de negócio corretas** — estoque nunca fica inconsistente, custo médio
   correto, vendas canceladas estornam, tudo auditado.
3. **Produto acabado** — interface caprichada, roda com um comando, testado, com CI.

## 2. Objetivos

- Cadastro de produtos, categorias e fornecedores.
- Entradas de mercadoria (notas de compra) com custo médio ponderado.
- Saídas: vendas (PDV), ajustes e perdas.
- Histórico de movimentações imutável (kardex) por produto.
- Relatórios: painel, vendas por período, curva ABC, reposição, valorização de estoque; exportação CSV.
- Controle de acesso por perfil (RBAC) configurável em tela.
- Trilha de auditoria.

### Não-objetivos

- Emissão de NF-e/NFC-e, integração com TEF/maquininha, financeiro (contas a pagar/receber),
  multi-loja, multi-tenant. Ficam listados como "próximos passos" no README.

### Anti-objetivos (falharia mesmo "funcionando")

- Saldo de estoque que pode divergir do histórico, ou ficar negativo por condição de corrida.
- Dinheiro em ponto flutuante.
- Permissões "chumbadas" no código do front sem validação no back.
- Visual de template genérico / tela de admin padrão.

## 3. Restrições

- Sobe inteiro com `docker compose up` e vem com dados de demonstração.
- Roda localmente no Windows, macOS e Linux.
- Código em inglês; interface e documentação em português (mercado-alvo: Brasil).

## 4. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **A. TypeScript ponta a ponta (Fastify + Prisma + PostgreSQL / React + Vite)** ✅ | Uma linguagem, tipos compartilhados, stack muito pedida no mercado, deploy simples | Requer cuidado com transações/locks no ORM |
| B. Java Spring Boot + React | Muito pedido em empresas grandes | Dois ecossistemas, mais verboso, setup mais pesado para quem avalia |
| C. Django full-stack (templates) | Rápido de construir, admin pronto | Front menos impressionante; admin pronto esconde a modelagem |

**Escolhida: A** (decisão do desenvolvedor, delegada pelo usuário). Maximiza a
demonstração de modelagem + front moderno com o menor atrito para quem clona o repo.

## 5. Arquitetura

Monorepo com npm workspaces:

```
apps/api   Fastify 5 · Prisma · PostgreSQL · Zod · Vitest
apps/web   React 19 · Vite · Tailwind CSS 4 · TanStack Query · React Router · Recharts
docker-compose.yml   postgres + api + web (nginx servindo o build e fazendo proxy de /api)
.github/workflows/ci.yml   lint, typecheck, testes (com Postgres de serviço), build
```

- API organizada por módulo (`auth`, `users`, `roles`, `products`, `categories`,
  `suppliers`, `stock`, `purchases`, `sales`, `reports`, `audit`), cada um com
  `routes` (HTTP + validação Zod) e `service` (regra de negócio, transações).
- Autenticação: JWT em cookie `httpOnly`, `SameSite=Lax`, 8 h. Senhas com `scrypt`
  (nativo do Node). Rate limit no login. Headers de segurança com `@fastify/helmet`.
- Autorização: cada rota declara a permissão exigida (`requirePermission('sales:cancel')`).
  As permissões do usuário são lidas do banco a cada requisição, então mudanças
  na matriz de perfis valem na hora.

## 6. Modelo de dados

Dinheiro em **centavos (inteiro)**; quantidades em **inteiros** (unidades).

- `roles`, `permissions`, `role_permissions` — RBAC orientado a dados.
- `users` — nome, e-mail único, hash de senha, perfil, ativo, último login.
- `categories`, `suppliers` (CNPJ único, contato).
- `products` — SKU único, código de barras único (opcional), unidade, categoria,
  fornecedor preferencial, `cost_cents` (custo médio), `price_cents`, `min_stock`,
  `stock_qty` (saldo cacheado), ativo. `CHECK (stock_qty >= 0)`,
  `CHECK (price_cents >= 0)`.
- `stock_movements` — **livro-razão imutável**: produto, tipo
  (`PURCHASE`, `SALE`, `SALE_CANCEL`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`, `LOSS`),
  quantidade com sinal, custo unitário, saldo após o movimento, referência
  (compra/venda), observação, usuário, data. `CHECK (quantity <> 0)`.
- `purchases` + `purchase_items` — nota de entrada: fornecedor, número da nota, itens com custo.
- `sales` + `sale_items` — número sequencial, vendedor, cliente (opcional), subtotal,
  desconto, total, forma de pagamento (`CASH`, `PIX`, `DEBIT`, `CREDIT`), status
  (`COMPLETED`, `CANCELED`), dados do cancelamento. Itens guardam **snapshot** de
  preço e custo (margem histórica não muda quando o produto muda).
- `audit_logs` — usuário, ação, entidade, id, payload JSON, IP, data.

### Invariantes

1. `products.stock_qty` = soma de `stock_movements.quantity` do produto (testado).
2. Toda alteração de saldo acontece numa transação que trava a linha do produto
   (`SELECT … FOR UPDATE`) e grava o movimento com `balance_after`.
3. Venda com quantidade maior que o saldo é rejeitada (409) — e o `CHECK` do banco
   é a última linha de defesa contra corrida.
4. Entrada recalcula custo médio: `(saldo × custo + qtd × custo_entrada) / (saldo + qtd)`.
5. Cancelamento de venda gera movimentos `SALE_CANCEL` devolvendo cada item; venda
   cancelada não pode ser cancelada de novo.
6. Movimentos nunca são editados nem apagados.

## 7. Perfis padrão

| Permissão | Admin | Gerente | Vendedor | Estoquista |
|---|:-:|:-:|:-:|:-:|
| Ver produtos | ✓ | ✓ | ✓ | ✓ |
| Editar produtos / categorias / fornecedores | ✓ | ✓ | | ✓ |
| Ver estoque / movimentações | ✓ | ✓ | ✓ | ✓ |
| Ajustar estoque | ✓ | ✓ | | ✓ |
| Lançar entradas | ✓ | ✓ | | ✓ |
| Vender (PDV) | ✓ | ✓ | ✓ | |
| Ver vendas | ✓ | ✓ | só as próprias | |
| Cancelar vendas | ✓ | ✓ | | |
| Relatórios | ✓ | ✓ | | |
| Auditoria | ✓ | ✓ | | |
| Usuários e perfis | ✓ | | | |

## 8. Telas

Login · Painel · PDV · Vendas (lista, detalhe, cancelar) · Produtos (lista, formulário,
detalhe com kardex) · Categorias · Fornecedores · Entradas (lista, nova entrada) ·
Movimentações / ajuste · Relatórios (vendas, curva ABC, reposição, valorização) ·
Usuários · Perfis (matriz de permissões) · Auditoria.

Menu e ações aparecem conforme as permissões; o back valida sempre.

## 9. Qualidade

- Testes de integração da API contra PostgreSQL real (Vitest): invariantes de
  estoque, custo médio, cancelamento, venda concorrente, RBAC (403 por perfil).
- Testes unitários de funções puras (custo médio, curva ABC, formatação).
- CI no GitHub Actions; README com diagrama ER (Mermaid), capturas de tela, ADRs.

## 10. Decisões deixadas ao construtor

Paleta e tipografia, bibliotecas de UI menores, formato exato dos endpoints,
volume e conteúdo dos dados de demonstração.
