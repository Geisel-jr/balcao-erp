# ADR-0002: Dinheiro em centavos inteiros

## Status
Aceita · 2026-12-12

## Contexto
Preços, custos, descontos e totais são somados e multiplicados o tempo todo. Ponto flutuante gera erros de arredondamento (`0.1 + 0.2`), e `Decimal` no ORM traz conversões e serialização especiais para o front.

## Decisão
Todo valor monetário é `Int` em centavos (`price_cents`, `total_cents`…), na API e no banco. A formatação para reais acontece só na borda (interface e CSV). O custo médio ponderado arredonda para o centavo mais próximo (meio para cima) a cada entrada.

## Alternativas consideradas
- **`NUMERIC(12,2)` / `Prisma.Decimal`**: exato, mas exige `decimal.js` no servidor e conversão no JSON. Rejeitada pela complexidade sem ganho no escopo.
- **`float`**: rejeitada; é o erro que esta ADR existe para evitar.

## Consequências
- Somas no SQL usam `::bigint` e são convertidas para `number` na API.
- O limite por linha é de cerca de R$ 21 milhões (int4), suficiente para um pequeno comércio.
- Quantidades também são inteiras (unidade, caixa, fardo). Venda a granel (kg) ficaria para uma evolução com escala decimal explícita.
