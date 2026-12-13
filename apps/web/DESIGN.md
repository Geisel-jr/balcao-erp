---
name: Balcão
description: Mini-ERP de estoque e vendas para o comércio do bairro, desenhado como um programa de identidade modernista brasileiro.
colors:
  ink: "#15171c"
  ink-2: "#3f4451"
  ink-3: "#626877"
  paper: "#edf0f3"
  plane: "#ffffff"
  wash: "#f6f7f9"
  line: "#dbdfe4"
  line-strong: "#b4bac3"
  ultra: "#1f3a9e"
  ultra-deep: "#172c7a"
  ultra-700: "#2449b4"
  ultra-600: "#2f5bd3"
  ultra-100: "#d6e0f8"
  ultra-50: "#ebf0fc"
  rail-ink: "#c3cef2"
  sol: "#f5b800"
  sol-50: "#fff6d6"
  sol-ink: "#6b4f00"
  verm: "#c8361e"
  verm-50: "#fcebe7"
  mata: "#1b7a4e"
  mata-50: "#e5f3ec"
  mov-in: "#2f5bd3"
  mov-sale: "#c07f00"
  mov-out: "#c0262d"
typography:
  display:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 78"
  headline:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 78"
  document-number:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    fontFeature: "'tnum' 1, 'lnum' 1"
    fontVariation: "'wdth' 78"
  figure:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "'tnum' 1, 'lnum' 1"
    fontVariation: "'wdth' 78"
  title:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 78"
  body:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  numeric:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    fontFeature: "'tnum' 1, 'lnum' 1"
    fontVariation: "'wdth' 88"
  label:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  table-head:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
rounded:
  none: "0px"
  xs: "2px"
spacing:
  hairline: "1px"
  cell-x: "16px"
  page-x-mobile: "20px"
  page-x: "32px"
  page-y: "24px"
  rail: "248px"
components:
  button-primary:
    backgroundColor: "{colors.ultra-600}"
    textColor: "{colors.plane}"
    rounded: "{rounded.xs}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.ultra-700}"
  button-primary-active:
    backgroundColor: "{colors.ultra-deep}"
  button-secondary:
    backgroundColor: "{colors.plane}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xs}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.wash}"
  button-danger:
    backgroundColor: "{colors.verm}"
    textColor: "{colors.plane}"
    rounded: "{rounded.xs}"
    padding: "0 16px"
    height: "40px"
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plane}"
    rounded: "{rounded.xs}"
    padding: "0 16px"
    height: "40px"
  input:
    backgroundColor: "{colors.plane}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "0 12px"
    height: "40px"
  input-disabled:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink-3}"
  selection-on:
    backgroundColor: "{colors.sol}"
    textColor: "{colors.ink}"
  selection-off:
    backgroundColor: "{colors.plane}"
    textColor: "{colors.ink-2}"
    height: "36px"
  badge-neutral:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.xs}"
    padding: "0 8px"
    height: "24px"
  badge-sol:
    backgroundColor: "{colors.sol-50}"
    textColor: "{colors.sol-ink}"
    rounded: "{rounded.xs}"
    padding: "0 8px"
    height: "24px"
  badge-verm:
    backgroundColor: "{colors.verm-50}"
    textColor: "{colors.verm}"
    rounded: "{rounded.xs}"
    padding: "0 8px"
    height: "24px"
  badge-mata:
    backgroundColor: "{colors.mata-50}"
    textColor: "{colors.mata}"
    rounded: "{rounded.xs}"
    padding: "0 8px"
    height: "24px"
  rail:
    backgroundColor: "{colors.ultra}"
    textColor: "{colors.plane}"
    width: "{spacing.rail}"
  nav-item:
    textColor: "{colors.rail-ink}"
    rounded: "{rounded.xs}"
    height: "36px"
    padding: "0 12px 0 28px"
  nav-item-active:
    backgroundColor: "{colors.ultra-deep}"
    textColor: "{colors.plane}"
  panel:
    backgroundColor: "{colors.plane}"
    rounded: "{rounded.none}"
  panel-header:
    typography: "{typography.title}"
    padding: "8px 16px"
    height: "48px"
  ledger-figure:
    backgroundColor: "{colors.plane}"
    typography: "{typography.figure}"
    padding: "16px 20px"
  table-head:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink-2}"
    typography: "{typography.table-head}"
    height: "40px"
  table-row:
    height: "48px"
    padding: "0 16px"
  pos-total:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sol}"
    padding: "20px 24px"
---

# Design System: Balcão

## Overview

**Creative North Star: "O Programa de Identidade do Balcão"**

Balcão é um programa de identidade modernista brasileiro (a tradição de Wollner, Aloísio Magalhães e da arte concreta) aplicado aos livros de uma loja de bairro. Grade estrita, uma única grotesca, cor plana e comprometida. A interface é uma ferramenta de operação: densa, legível sob pressão no caixa, e honesta sobre de onde vem cada número. O trilho ultramarino segura a navegação; o trabalho acontece em planos brancos sobre um papel frio, divididos por fios de 1px.

A cor é um sistema de sinais, não decoração. O ultramarino é a estrutura e a ação; o amarelo-sol marca uma única coisa, "o que está selecionado agora"; o vermelhão é crítico; o verde é ganho. Os movimentos de estoque têm gramática própria de glifos (forma = tipo, cor = direção), e a assinatura do sistema é a escada de estoque: o saldo desenhado só com ângulos retos, cada degrau com a cor e o glifo do movimento que o causou.

O sistema recusa o modelo padrão da categoria: painel cinza com acento azul e um cartão com sombra por métrica. Não há gradientes, vidro, cartões dentro de cartões nem cantos arredondados acima de 2px.

**Key Characteristics:**
- Trilho ultramarino (#1f3a9e) + papel frio + planos brancos divididos por fios de 1px.
- Uma família (Archivo Variable); hierarquia pelo eixo de largura e pelo peso, não por uma segunda fonte.
- Números sempre tabulares e semicondensados; números-documento como manchete.
- Amarelo-sol como marca única de seleção.
- Glifos de movimento: forma + cor, nunca só cor.
- Movimento curto (150–220ms, ease-out-expo) e só onde informa estado.

## Colors

Paleta de programa de identidade: tinta quase preta, papel frio, um azul estrutural e três sinais planos com papéis fixos.

### Primary
- **Ultramar do Trilho** (ultra): fundo do trilho lateral, da barra superior no celular e do painel esquerdo do login. É a casca da aplicação, não um acento.
- **Ultramar Profundo** (ultra-deep): item de navegação ativo dentro do trilho, fundo da marca e estado pressionado do botão primário.
- **Ultramar de Ação** (ultra-600): botão primário, barras dos gráficos de faturamento e de ranking, anel de foco, `accent-color` e cursor de texto. Hover em ultra-700.
- **Ultramar Lavado** (ultra-50 / ultra-100): hover de linhas clicáveis de tabela (ultra-50 a 60%) e o selo de tom ultra.
- **Tinta do Trilho** (rail-ink): rótulos de grupo, papel do usuário e ícones secundários sobre o ultramar.

### Secondary
- **Amarelo-Sol** (sol): a única marca de seleção e de "agora". Quadrado do item ativo na navegação, atalho de período ativo, filtro ativo da escada, forma de pagamento escolhida no PDV, sublinhado da aba ativa, seleção de texto, linha de estoque mínimo e ponto ativo dos gráficos. O total do PDV é amarelo sobre tinta.
- **Sol Lavado / Tinta de Sol** (sol-50 / sol-ink): selo "Baixo" de estoque e números de aviso. sol-ink é o único amarelo permitido como texto sobre fundo claro.

### Tertiary
- **Vermelhão** (verm / verm-50): crítico. Estoque zerado, erros de campo, variação negativa, botão de perigo.
- **Verde-Mata** (mata / mata-50): ganho. Variação positiva e o quadrado de saldo normal.
- **Movimentos** (mov-in / mov-sale / mov-out): cor de direção dos glifos e degraus da escada. Entradas em azul, vendas em ocre, saídas por ajuste ou perda em vermelho. Esse trio foi validado para daltonismo em todos os pares e é separado de verm de propósito; não substitua um pelo outro.

### Neutral
- **Tinta** (ink): texto principal, linha da escada e do capital em estoque, bloco do total no PDV, botão escuro. Nunca preto puro.
- **Tinta 2 / Tinta 3** (ink-2 / ink-3): texto secundário, rótulos de campo e cabeçalhos de tabela; notas, dicas, eixos e placeholders.
- **Papel Frio** (paper): fundo da aplicação, trilho das barras de ranking, selo neutro.
- **Plano** (plane): superfície de trabalho (painéis, faixa de números, cabeçalho de página, campos, diálogos).
- **Lavado** (wash): cabeçalho fixo de tabela, rodapé de diálogo, coluna de fechamento do PDV, hover de botão secundário.
- **Fio / Fio Forte** (line / line-strong): fios divisórios de 1px; line-strong para bordas de controles e a linha sob o cabeçalho da tabela.

### Named Rules
**The One Mark Rule.** O amarelo-sol significa "selecionado / agora" e nada mais. Se algo é amarelo e não está selecionado, ativo ou marcando o mínimo, está errado.

**The Shape-and-Color Rule.** Nenhum estado depende só de cor: selos levam texto e quadrado, variações levam seta e sinal, movimentos levam glifo.

## Typography

**Display Font:** Archivo Variable (com ui-sans-serif, system-ui)
**Body Font:** Archivo Variable
**Label/Mono Font:** Archivo Variable, com numerais tabulares a 88% de largura

**Character:** Uma grotesca trabalhadora faz todos os papéis. Títulos e números grandes usam o eixo de largura comprimido a 78% (utilitário `condensed`); números em tabelas e campos usam tabular + lining a 88% (utilitário `num`). O `html` tem 15px, então tamanhos em rem escalam a partir de 15px.

### Hierarchy
- **Display** (700, 56px, 0.95, condensado): só a frase do login sobre o ultramar.
- **Headline** (700, 36px, 1, condensado): título de página no cabeçalho.
- **Document number** (700, 34px, `num condensed`): "Venda #1234", "Entrada #45"; o número do documento é a manchete do detalhe.
- **Figure** (600, 30px, 1, `num condensed`): números da faixa do livro (LedgerStrip). O total do PDV sobe para 52px em amarelo-sol.
- **Title** (700, 18px, condensado): título de Panel. Títulos de diálogo em 600, text-lg.
- **Body** (400, 0.875rem): texto corrente, células de tabela, botões médios (500).
- **Label** (500, 13px): rótulos de campo, legendas de figura, dicas e erros.
- **Table head** (600, 12.5px): cabeçalhos de coluna, em caixa normal.

### Named Rules
**The One Face Rule.** Hierarquia pelo eixo de largura e pelo peso. Nunca uma segunda família.

**The Tabular Rule.** Todo número que se compara com outro (dinheiro, quantidade, data, contagem) usa `num`; colunas numéricas alinham à direita.

## Layout

Grade de aplicação: trilho fixo de 248px à esquerda a partir de `lg` (1024px) e área de trabalho fluida. Abaixo de `lg`, o trilho vira barra superior ultramarina de 56px com gaveta deslizante (até 300px ou 86vw). O cabeçalho de página é uma faixa branca com fio inferior, título condensado à esquerda e ações/período à direita; o corpo tem 20px de margem lateral no celular e 32px a partir de `md`, com 24px verticais.

Ritmo denso e regular: linhas de tabela de 48px, cabeçalho de tabela de 40px, células com 16px laterais, cabeçalhos de Panel com mínimo de 48px. A faixa de números (LedgerStrip) é uma grade de colunas divididas por fios que vai de 1 para 2, 3, 4 ou 6 colunas conforme a largura. O PDV é uma tela única: busca por código em cima à esquerda, carrinho no centro, coluna de fechamento à direita com o bloco de total em tinta.

## Elevation & Depth

O sistema é plano. Profundidade vem de planos brancos sobre o papel frio e de fios de 1px, não de sombras. Sombra existe apenas em camadas que flutuam acima do conteúdo (diálogo, lista suspensa, dica de gráfico, aviso), sempre difusa, com deslocamento só para baixo e matiz da tinta.

### Shadow Vocabulary
- **Diálogo** (`box-shadow: 0 24px 64px -16px rgb(21 23 28 / 0.35)`): diálogos centrais e laterais; fundo `rgb(21 23 28 / 0.45)`.
- **Lista suspensa** (`box-shadow: 0 16px 40px -16px rgb(21 23 28 / 0.35)`): seletor de produto e resultados da busca do PDV.
- **Dica / aviso** (`box-shadow: 0 8px 24px -8px rgb(21 23 28 / 0.3)`; avisos em `0 12px 32px -12px`): tooltips dos gráficos e toasts.

### Named Rules
**The Flat Ground Rule.** Painéis, faixas e tabelas nunca têm sombra. Se fica no fluxo da página, separa-se por fio; só o que flutua ganha sombra.

## Shapes

Formas da arte concreta: retângulos, quadrados, círculos e triângulos planos. Cantos de 0 a 2px (2px em botões, campos, selos e itens de navegação; 0 em painéis, faixas, quadrados de seleção e controles do PDV). Fios de 1px dividem tudo; grupos de botões (atalhos de período, formas de pagamento) são segmentos encostados separados por fios, sem espaço entre eles. Gráficos dobram só em ângulo reto (`stepAfter`) e barras são exatamente proporcionais ao valor. O avatar do usuário é um quadrado, não um círculo.

Glifos de movimento: quadrado cheio = compra; quadrado vazado = ajuste de entrada; círculo cheio = venda; anel = estorno; meio-quadrado = ajuste de saída; triângulo = perda.

## Components

### Buttons
Diretos e retangulares.
- **Shape:** quase reto (2px); alturas 32 / 40 / 48px.
- **Primary:** ultramar de ação com texto branco, peso 500; hover ultra-700, pressionado ultra-deep; desabilitado a 45%.
- **Secondary (padrão):** plano branco com borda line-strong; hover borda ink-3 e fundo lavado.
- **Ghost / Danger / Dark:** ghost em ink-2 com hover tinta a 6%; danger em vermelhão; dark em tinta (usado para fechar a venda).
- **Hover / Focus:** só cor, 150ms. Foco: contorno de 2px ultra-600 com 2px de afastamento em todo elemento focável.

### Chips (seleção)
- **Style:** segmentos retangulares encostados (atalhos de período, formas de pagamento) ou botões com borda line (filtros da escada).
- **State:** ligado = fundo amarelo-sol, texto tinta, peso 600; desligado = plano branco, texto ink-2. Usa `aria-pressed` ou rádio.

### Cards / Containers
Não há cartões. Há o **Panel** e a **LedgerStrip**.
- **Corner Style:** 0.
- **Background:** plano branco sobre papel.
- **Shadow Strategy:** nenhuma (ver Elevation & Depth).
- **Border:** 1px line; o cabeçalho do Panel é separado por fio, com título condensado de 18px.
- **Internal Padding:** 16px no cabeçalho do Panel; 16px × 20px em cada figura da LedgerStrip.

### Inputs / Fields
- **Style:** plano branco, borda line-strong, 2px de canto, 40px (36px em barras de filtro), rótulo de 13px acima.
- **Focus:** borda ultra-600 mais anel de 2px ultra-600 a 25%.
- **Error / Disabled:** borda vermelhão e mensagem de 13px abaixo com `role="alert"`; desabilitado em fundo lavado com texto ink-3. Obrigatório marcado com asterisco vermelhão.

### Navigation
- **Trilho:** fundo ultramar, marca no topo, itens agrupados por função com rótulo de grupo em rail-ink (12px, 600), usuário e papel no rodapé separados por fio branco a 12%.
- **Item:** 36px, 14px, ícone de 18px; inativo em branco a 80%, hover em branco a 8%; ativo em ultra-deep, 600.
- **Marca de ativo:** um quadrado amarelo-sol de 7px que desliza entre itens (transição de `top`, 200ms ease-out-expo).
- **Abas:** texto ink-3 → tinta 600 quando ativa, com sublinhado amarelo-sol de 3px.

### Tables
Cabeçalho fixo em fundo lavado com fio forte embaixo; linhas de 48px separadas por fio; colunas numéricas à direita com `num`; linhas clicáveis ganham ultra-50 no hover. Carregamento em linhas-esqueleto.

### Stock Staircase (assinatura)
O saldo do produto como gráfico em degraus: linha de tinta em `stepAfter`, cada degrau com um riser vertical de 3px na cor do movimento e o glifo do movimento no ponto. A linha tracejada amarela marca o estoque mínimo. Filtros por tipo destacam um grupo e baixam os demais a 25%. A mesma linguagem aparece no painel como "Capital em estoque" (linha de tinta em degraus, ponto ativo amarelo).

### PDV Total
Bloco de tinta no topo da coluna de fechamento, total em 52px `num condensed` amarelo-sol, que "tica" (160ms, desce 6px e acende) a cada mudança no carrinho.

### Motion
150–220ms com ease-out-expo (`cubic-bezier(0.16, 1, 0.3, 1)`): cor em 150ms, quadrado da navegação 200ms, diálogo central 180ms (pop-in), diálogo lateral e gaveta 200–220ms (slide-in), total do PDV 160ms. `prefers-reduced-motion` zera tudo.

## Do's and Don'ts

### Do:
- **Do** dividir planos com fios de 1px (line) e manter painéis, faixas e tabelas sem sombra.
- **Do** usar amarelo-sol só para o estado selecionado/ativo e para o mínimo de estoque; texto amarelo sobre claro só em sol-ink.
- **Do** compor todo número com `num` (tabular, 88%) e títulos/figuras com `condensed` (78%).
- **Do** acompanhar cada cor de estado com forma, seta, glifo ou texto.
- **Do** desenhar séries de estoque em degraus retos e barras exatamente proporcionais, sem tampas arredondadas.
- **Do** manter cantos em 0 ou 2px e o anel de foco de 2px ultra-600 em todo controle.
- **Do** dar ao número do documento o maior tamanho na tela de detalhe.

### Don't:
- **Don't** usar cartões com sombra por métrica, cartões dentro de cartões, gradientes ou vidro.
- **Don't** introduzir uma segunda família tipográfica; hierarquia vem da largura e do peso.
- **Don't** usar raios acima de 2px nem formas em pílula.
- **Don't** trocar o trio de movimentos (mov-in / mov-sale / mov-out) por verm, mata ou outras cores; ele é validado para daltonismo como conjunto.
- **Don't** usar preto puro; a tinta é #15171c.
- **Don't** animar nada além de mudança de estado, o quadrado da navegação, a entrada de camadas e o total do PDV.
