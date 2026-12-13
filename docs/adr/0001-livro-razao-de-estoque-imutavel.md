# ADR-0001: Estoque como livro-razão imutável com saldo em cache

## Status
Aceita · 2026-12-12

## Contexto
O saldo de estoque é o número mais sensível de um ERP de comércio: se ele diverge da prateleira, a loja vende o que não tem e deixa de comprar o que falta. Precisamos de saldo rápido para listar e vender, e também de responder "por que o saldo é esse?" para qualquer produto.

## Decisão
- Toda mudança de saldo é uma linha em `stock_movements` (compra, venda, estorno, ajuste de entrada, ajuste de saída, perda), com quantidade com sinal, custo unitário, **saldo após o movimento**, autor e referência ao documento (venda ou entrada).
- `products.stock_qty` é um cache do somatório, atualizado na mesma transação que grava o movimento.
- Uma única função (`applyMovement`) altera saldo. Não existe rota nem serviço de edição ou exclusão de movimento.
- O banco reforça as regras: trigger que bloqueia `UPDATE`/`DELETE` em `stock_movements`, `CHECK (stock_qty >= 0)`, `CHECK (balance_after >= 0)` e `CHECK` que amarra o sinal da quantidade ao tipo do movimento.
- Os testes conferem a invariante `stock_qty = SUM(quantity)`; o seed confere de novo ao final.

## Alternativas consideradas
- **Só o saldo na tabela de produtos**: simples, mas perde a história e não explica divergências. Rejeitada.
- **Só o livro-razão, saldo calculado na leitura**: sem risco de divergência, mas toda listagem viraria uma agregação. Rejeitada pelo custo de leitura; o cache transacional dá o mesmo resultado.
- **Event sourcing completo**: poder desnecessário para o escopo, com mais infraestrutura. Rejeitada.

## Consequências
- O kardex de cada produto sai direto da tabela; a "escada de estoque" da interface é o desenho dela.
- Correções são novos movimentos (ajuste), nunca edições, como em contabilidade.
- Escrever saldo exige passar por `applyMovement`; o trigger impede atalhos até em SQL manual.
