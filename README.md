# Balcão · Mini-ERP de estoque e vendas

[![CI](https://github.com/Geisel-jr/balcao-erp/actions/workflows/ci.yml/badge.svg)](https://github.com/Geisel-jr/balcao-erp/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-ponta_a_ponta-1f3a9e)
![Testes](https://img.shields.io/badge/testes-138-1b7a4e)
![Licença](https://img.shields.io/badge/licença-MIT-15171c)

Sistema de estoque e vendas para o pequeno comércio: cadastro de produtos, entradas de mercadoria com custo médio, caixa (PDV), relatórios gerenciais e controle de acesso por perfil.

O foco do projeto é a parte que costuma ficar frágil nesses sistemas: **o saldo de estoque nunca diverge do histórico**. Todo movimento fica num livro-razão que o próprio banco de dados impede de editar, duas vendas simultâneas da última unidade não passam juntas e cada número dos relatórios pode ser rastreado até as movimentações que o geraram.

![Painel](docs/screenshots/02-painel.png)

> Os dados das imagens são fictícios, gerados pelo seed: um mercadinho de bairro com 74 produtos e 120 dias de vendas.

## Sumário

- [O que ele faz](#o-que-ele-faz)
- [Como rodar](#como-rodar)
- [Modelagem de dados](#modelagem-de-dados)
- [Regras de negócio garantidas](#regras-de-negócio-garantidas)
- [Perfis e permissões](#perfis-e-permissões)
- [Arquitetura](#arquitetura)
- [Testes e qualidade](#testes-e-qualidade)
- [Decisões de arquitetura (ADRs)](#decisões-de-arquitetura-adrs)
- [Próximos passos](#próximos-passos)

## O que ele faz

| Área              | Recursos                                                                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Caixa (PDV)**   | Leitura de código de barras, busca por nome ou SKU, multiplicador `6*código`, desconto, quatro formas de pagamento, cálculo de troco, atalhos de teclado (F2, F9, Alt+1–4)              |
| **Vendas**        | Histórico com filtros, detalhe com preço e custo da época, cancelamento com motivo que devolve os itens ao estoque                                                                      |
| **Produtos**      | Cadastro com SKU, EAN, categoria, fornecedor, preço e estoque mínimo; custo médio e saldo calculados pelo sistema                                                                       |
| **Estoque**       | Livro-razão de movimentações, ajustes e perdas com justificativa, gráfico do saldo ao longo do tempo                                                                                    |
| **Entradas**      | Nota de compra com vários itens e prévia do novo custo médio de cada produto antes de lançar                                                                                            |
| **Relatórios**    | Painel com comparação ao período anterior e capital em estoque dia a dia, vendas por dia ou mês, curva ABC, sugestão de reposição, valor do estoque; exportação CSV pronta para o Excel |
| **Administração** | Usuários, perfis personalizáveis numa matriz de permissões, trilha de auditoria de toda alteração                                                                                       |

<table>
  <tr>
    <td><img src="docs/screenshots/04-caixa-pdv.png" alt="Caixa com quatro itens, pagamento em dinheiro e troco calculado"></td>
    <td><img src="docs/screenshots/03-produto-escada-de-estoque.png" alt="Detalhe de produto com o gráfico de saldo em degraus"></td>
  </tr>
  <tr>
    <td align="center"><b>Caixa</b>: teclado primeiro, troco automático</td>
    <td align="center"><b>Escada de estoque</b>: cada degrau é um movimento do livro-razão</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/05-curva-abc.png" alt="Relatório de curva ABC"></td>
    <td><img src="docs/screenshots/06-matriz-de-permissoes.png" alt="Matriz de permissões por perfil"></td>
  </tr>
  <tr>
    <td align="center"><b>Curva ABC</b> por faturamento</td>
    <td align="center"><b>Permissões</b> editáveis, valem na hora</td>
  </tr>
</table>

## Como rodar

### Com Docker (um comando)

```bash
docker compose up --build
```

Abra **http://localhost:8080**. Na primeira subida a API cria as tabelas e popula o banco com os dados de demonstração (cerca de um minuto).

| Perfil        | E-mail                | O que vê                                     |
| ------------- | --------------------- | -------------------------------------------- |
| Administrador | `admin@balcao.dev`    | Tudo, inclusive usuários e perfis            |
| Gerente       | `gerente@balcao.dev`  | Painel, relatórios, cancelamentos, auditoria |
| Vendedor      | `vendedor@balcao.dev` | Caixa e as próprias vendas                   |
| Estoquista    | `estoque@balcao.dev`  | Produtos, entradas e ajustes                 |

Senha de todas: `balcao123`. A tela de login tem atalhos para preencher cada conta.

### Em modo de desenvolvimento

Requisitos: Node 22+ e Docker (só para o PostgreSQL).

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run db:up          # PostgreSQL na porta 5433
npm run db:migrate     # cria as tabelas
npm run db:seed        # dados de demonstração
npm run dev            # API em :3333 e web em :5173
```

A documentação interativa da API (OpenAPI) fica em **http://localhost:3333/api/docs**.

| Comando                 | O que faz                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | API e web com recarga automática                                                                                                                                                                                                                                                                                           |
| `npm test`              | Testes da API (contra PostgreSQL real) e do web                                                                                                                                                                                                                                                                            |
| `npm run lint`          | ESLint em todo o monorepo                                                                                                                                                                                                                                                                                                  |
| `npm run typecheck`     | Checagem de tipos dos dois apps                                                                                                                                                                                                                                                                                            |
| `npm run build`         | Build de produção                                                                                                                                                                                                                                                                                                          |
| `npm run screenshots`   | Regera as imagens deste README a partir do app rodando                                                                                                                                                                                                                                                                     |
| `npm run db:demo`       | **Apaga** o banco de desenvolvimento e recria os dados de demonstração do zero                                                                                                                                                                                                                                             |
| `npm run demo:video`    | Grava um vídeo guiado de todo o sistema (legendas e cursor incluídos) em `media/`, em WebM e, com `ffmpeg` instalado, em MP4                                                                                                                                                                                               |
| `npm run social:videos` | Gera vídeos para redes sociais em `media/social/`: clipes e Reel verticais (1080×1920) para o Instagram e um vídeo de 1920×1080 para o LinkedIn, com cartões de abertura e encerramento (requer `ffmpeg`). Com `SOCIAL_MUSIC=<arquivo>`, gera também o Reel montado no ritmo da música, com cliques e teclas sincronizados |
| `npm run code:video`    | Grava em `media/code/` um vídeo do código sendo digitado num editor (modelo de dados, regras no banco, trava de linha e o teste de concorrência), terminando com a suíte de testes rodando, com trilha sonora sintetizada e sincronizada a cada tecla; sai em 1920×1080 e em 1080×1920 para Reels (requer `ffmpeg`)        |

## Modelagem de dados

```mermaid
erDiagram
    roles ||--o{ role_permissions : concede
    permissions ||--o{ role_permissions : ""
    roles ||--o{ users : ""
    categories ||--o{ products : agrupa
    suppliers |o--o{ products : "fornecedor preferencial"
    products ||--o{ stock_movements : "livro-razão"
    users ||--o{ stock_movements : registra
    suppliers ||--o{ purchases : ""
    purchases ||--|{ purchase_items : contém
    purchases |o--o{ stock_movements : origina
    users ||--o{ sales : vende
    sales ||--|{ sale_items : contém
    sales |o--o{ stock_movements : origina
    products ||--o{ sale_items : ""
    products ||--o{ purchase_items : ""
    users |o--o{ audit_logs : ""

    products {
        uuid id PK
        varchar sku UK
        varchar barcode UK
        int cost_cents "custo médio ponderado"
        int price_cents
        int min_stock
        int stock_qty "cache do livro-razão, CHECK >= 0"
    }
    stock_movements {
        uuid id PK
        enum type "PURCHASE, SALE, SALE_CANCEL, ADJUSTMENT_IN, ADJUSTMENT_OUT, LOSS"
        int quantity "com sinal; CHECK coerente com o tipo"
        int unit_cost_cents
        int balance_after "saldo após o movimento"
        uuid sale_id FK
        uuid purchase_id FK
    }
    sales {
        uuid id PK
        int number UK "sequencial"
        int subtotal_cents
        int discount_cents "CHECK <= subtotal"
        int total_cents "CHECK = subtotal - desconto"
        enum payment_method
        enum status "COMPLETED, CANCELED"
    }
    sale_items {
        int quantity
        int unit_price_cents "snapshot do preço"
        int unit_cost_cents "snapshot do custo"
    }
```

Escolhas que valem destacar:

- **Dinheiro em centavos inteiros**, nunca ponto flutuante ([ADR-0002](docs/adr/0002-dinheiro-em-centavos-inteiros.md)).
- **IDs UUID v7**, ordenáveis por tempo, e número sequencial legível para vendas e entradas.
- **Snapshot de preço e custo** em cada item vendido: a margem de uma venda antiga não muda quando o cadastro muda.
- **Regras no banco, não só na aplicação**: `CHECK`s de saldo, desconto, total e coerência do cancelamento, mais um trigger que torna `stock_movements` somente-inserção. O SQL está na [migração inicial](apps/api/prisma/migrations).

## Regras de negócio garantidas

Cada item abaixo tem teste automatizado em [`apps/api/test`](apps/api/test).

1. **Saldo = soma do livro-razão.** Só uma função altera saldo, sempre gravando o movimento com o saldo resultante ([ADR-0001](docs/adr/0001-livro-razao-de-estoque-imutavel.md)).
2. **Sem venda além do estoque, nem por concorrência.** A transação trava as linhas dos produtos (`SELECT … FOR UPDATE`) em ordem fixa. Duas vendas simultâneas da última unidade resultam em uma aprovada e uma recusada com `409` ([ADR-0005](docs/adr/0005-concorrencia-com-trava-de-linha.md)).
3. **Custo médio ponderado** recalculado a cada entrada: `(saldo × custo + qtd × custo_entrada) / (saldo + qtd)`, arredondado ao centavo.
4. **Cancelamento devolve o estoque** com movimentos de estorno; uma venda cancelada não pode ser cancelada de novo, nem por duas requisições ao mesmo tempo.
5. **Validações de documento**: produto repetido na mesma venda ou nota, desconto maior que o subtotal, produto inativo e fornecedor inativo são recusados com mensagens em português.
6. **Movimentos não se editam.** Correção é um novo ajuste, com motivo obrigatório e registro na auditoria.

## Perfis e permissões

As permissões são dados no banco, editáveis na tela de perfis, e a API as lê a cada requisição: tirar uma permissão vale na próxima ação do usuário, sem esperar o token expirar ([ADR-0003](docs/adr/0003-rbac-orientado-a-dados.md)).

| Permissão                          | Admin | Gerente |    Vendedor    | Estoquista |
| ---------------------------------- | :---: | :-----: | :------------: | :--------: |
| Ver produtos e cadastros           |   ✓   |    ✓    |       ✓        |     ✓      |
| Cadastrar e editar produtos        |   ✓   |    ✓    |                |     ✓      |
| Ver estoque e movimentações        |   ✓   |    ✓    |       ✓        |     ✓      |
| Ajustar estoque e registrar perdas |   ✓   |    ✓    |                |     ✓      |
| Ver e lançar entradas              |   ✓   |    ✓    |                |     ✓      |
| Vender no caixa                    |   ✓   |    ✓    |       ✓        |            |
| Ver vendas                         | todas |  todas  | só as próprias |            |
| Cancelar vendas                    |   ✓   |    ✓    |                |            |
| Painel e relatórios                |   ✓   |    ✓    |                |            |
| Auditoria                          |   ✓   |    ✓    |                |            |
| Usuários e perfis                  |   ✓   |         |                |            |

Quem não tem acesso recebe `403` antes de qualquer validação. Um vendedor que tenta abrir a venda de outro recebe `404`, para não confirmar que ela existe. O administrador não consegue desativar a si mesmo nem tirar do próprio perfil a gestão de usuários.

## Arquitetura

```
apps/
  api/                      Fastify 5 · Prisma 7 · PostgreSQL 17 · Zod · Vitest
    prisma/                 schema, migrações (com CHECKs e trigger) e seed
    src/modules/<área>/     routes.ts (HTTP + validação) e service.ts (regras + transação)
    test/                   testes de integração contra banco real
  web/                      React 19 · Vite · Tailwind CSS 4 · TanStack Query · Recharts
    src/pages/              uma pasta por área
    src/components/ui/      sistema de componentes próprio
docs/
  adr/                      decisões de arquitetura
  design/                   documento de design e plano de implementação
```

- **Proxy confiável explícito**: a API só lê `X-Forwarded-For` quando `TRUST_PROXY_HOPS` diz quantos proxies existem à frente (1 no Docker, atrás do nginx, que sobrescreve o cabeçalho). Assim o limite de tentativas e o IP da auditoria não podem ser forjados.
- **Mesma origem**: o web chama `/api`, servido pelo proxy do Vite em desenvolvimento e pelo nginx no Docker. A sessão é um JWT em cookie `httpOnly` ([ADR-0004](docs/adr/0004-sessao-em-cookie-httponly.md)).
- **Erros padronizados**: toda falha volta como `{ error: { code, message, details } }`; o front mapeia `details` para o campo do formulário.
- **Relatórios em SQL**: agregações no banco, agrupando por dia no fuso da loja (`America/Sao_Paulo`).
- **CSV para o Excel brasileiro**: BOM UTF-8, `;` como separador, vírgula decimal e proteção contra injeção de fórmulas.

### Interface

A identidade visual parte do design modernista brasileiro (Alexandre Wollner, Aloísio Magalhães, arte concreta): grade rígida, uma única família tipográfica (Archivo, com eixo de largura para os números) e cor plana com função. O azul ultramar é a estrutura, o amarelo marca o que está ativo e o vermelho só aparece em situação crítica. Os tipos de movimento usam forma e cor juntas (quadrado, círculo, triângulo), com paleta validada para daltonismo. O registro completo está em [`apps/web/DESIGN.md`](apps/web/DESIGN.md).

<img src="docs/screenshots/08-painel-celular.png" alt="Painel no celular" width="280">

## Testes e qualidade

- **125 testes de integração da API** contra PostgreSQL real: invariantes do livro-razão, custo médio, concorrência (venda e cancelamento simultâneos), RBAC por perfil, relatórios, CSV e autenticação, incluindo tentativa de burlar o limite de login com `X-Forwarded-For` forjado.
- **13 testes do web**: valores em reais, regra do Enter no caixa (nunca usa resultado de busca antiga) e redirecionamento seguro após o login.
- **CI no GitHub Actions**: lint, Prettier, tipos, testes do web, build, auditoria de dependências e testes da API com um PostgreSQL de serviço.
- **Acessibilidade**: navegação completa por teclado, foco visível, estados com texto e forma além da cor, contraste AA.

## Decisões de arquitetura (ADRs)

| #                                                        | Decisão                                               |
| -------------------------------------------------------- | ----------------------------------------------------- |
| [0001](docs/adr/0001-livro-razao-de-estoque-imutavel.md) | Estoque como livro-razão imutável com saldo em cache  |
| [0002](docs/adr/0002-dinheiro-em-centavos-inteiros.md)   | Dinheiro em centavos inteiros                         |
| [0003](docs/adr/0003-rbac-orientado-a-dados.md)          | Permissões como dados, checadas a cada requisição     |
| [0004](docs/adr/0004-sessao-em-cookie-httponly.md)       | Sessão em cookie httpOnly na mesma origem             |
| [0005](docs/adr/0005-concorrencia-com-trava-de-linha.md) | Concorrência de estoque com trava pessimista de linha |
| [0006](docs/adr/0006-monorepo-typescript.md)             | Monorepo TypeScript com Fastify, Prisma e React       |

## Próximos passos

Fora do escopo desta versão, em ordem de valor para uma loja real:

- Emissão de NFC-e e integração com maquininhas (TEF).
- Venda a granel (quantidades decimais em kg).
- Contas a pagar e a receber ligadas às entradas e vendas.
- Inventário guiado por contagem, com divergências aplicadas em lote.
- Várias lojas com transferência de estoque entre elas.

## Licença

[MIT](LICENSE)
