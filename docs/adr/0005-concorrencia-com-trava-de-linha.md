# ADR-0005: Concorrência de estoque com trava pessimista de linha

## Status
Aceita · 2026-12-12

## Contexto
Dois caixas podem vender a última unidade no mesmo segundo. Ler o saldo, checar e gravar em passos separados deixa as duas vendas passarem.

## Decisão
- Toda operação que mexe em saldo roda numa transação que começa com `SELECT … FROM products WHERE id = ANY($1) ORDER BY id FOR UPDATE`.
- Os produtos são sempre travados em ordem de id, para que duas transações com os mesmos itens nunca se bloqueiem em ciclo (deadlock).
- A checagem de saldo acontece depois da trava; a segunda venda espera, vê o saldo atualizado e recebe `409 INSUFFICIENT_STOCK` com o disponível de cada item.
- O cancelamento trava a linha da venda, para que dois cancelamentos simultâneos não devolvam o estoque duas vezes.
- O `CHECK (stock_qty >= 0)` é a última linha de defesa se algum caminho escapar da regra.

## Alternativas consideradas
- **Trava otimista (coluna de versão + retry)**: boa para baixa disputa, mas exige laço de nova tentativa em cada serviço. Rejeitada pela simplicidade da trava curta.
- **`SERIALIZABLE`**: correto, mas transforma conflitos em erros de serialização que precisam de retry. Rejeitada.
- **`UPDATE … SET stock_qty = stock_qty - n WHERE stock_qty >= n`**: atômico para um item, mas não resolve custo médio nem várias linhas com mensagem de erro por item. Rejeitada.

## Consequências
- Há um teste que dispara duas vendas simultâneas da última unidade e exige exatamente um 201 e um 409.
- As travas duram só a transação (milissegundos); disputa real só acontece no mesmo produto.
