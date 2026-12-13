---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface brief: Balcão web app (all authenticated screens + login)

Scope: the whole operating app (login, painel, PDV, vendas, produtos, estoque, entradas, relatórios, administração). Visitor mode: **Operate**. Built code-led.

Audience & job: counter staff ringing sales fast; stock clerk entering invoices; manager reading numbers and deciding reorders; owner managing access. Secondary: portfolio evaluators opening the demo for minutes.

Constraints: pt-BR copy, R$ / dd/mm/aaaa, keyboard-first PDV, every screen respects role permissions, WCAG AA.

Decision: unattended. The owner delegated every choice ("pode seguir como achar melhor"), so the assigned direction was taken without a decision page; challengers judged in-thread.

## Direction contract

THESIS: Balcão is a Brazilian modernist identity program applied to a shop's books: the Wollner / Aloísio Magalhães / arte concreta tradition of strict grids, one grotesque, and committed flat color. It refuses the category default of a grey admin template with a blue accent and card-per-metric dashboards.

OWN-WORLD: Ultramarine shell rail (#1F3A9E family) on a cool paper ground with white work planes; signal yellow (#F5B800) as the one mark of selection and "now"; vermilion for critical; deep green for gains; ink near-black, never pure. One workhorse grotesque (Archivo, variable width axis) with tabular numerals; numbers set semi-condensed. Hairline 1px rules divide; zero to 2px radii; no cards-in-cards, no glass, no gradients. Movement glyphs: square = entrada, circle = venda, half-square = ajuste, triangle = perda, ring = estorno; shape plus color, never color alone.

STORY: The user sees where every unit went. A number is never a dead end: balances open their ledger, sales open their items, reports open the products behind them.

FIRST VIEWPORT: Left ultramarine rail (logo mark, nav grouped by job, yellow square marks the active item, user + role at the foot). Top bar with page title, period control and primary action. Painel: one row of four ledger figures set large in condensed numerals with the delta vs previous period, then the daily revenue chart full-width, then top products ranked and the reorder list side by side. PDV: code input owns the top-left, cart table center, total block right in black with yellow total.

FORM: Brazilian modernist identity program / arte concreta, position 4 of 7 on the ordered list (encarte de supermercado; caderneta de fiado; letreiro pintado; modernist identity program; azulejo de mercearia; banca de feira; sinalização dos Correios). seed:536d0575ef76c963
Raises from declined challengers:
- From the design annual plate section: hairline discipline; tables and panels are divided by 1px rules on one grid, never boxed in shadowed cards.
- From the Saville catalog sleeve: every document carries its number as its headline (Venda #1234, Entrada #45), set as the largest type on detail views.
- From the transit diagram: the kardex chart bends only at right angles; the filtered movement type burns brightest, the rest drop to 25% ink.
- From the labanotation score: bar lengths are exactly proportional to value; no rounded caps, no decorative padding inside bars.
- From the character goods catalog: rankings are live state (top products show rank numerals as the row's lead).
- From the variable font specimen: one face does every job, hierarchy by the width axis and weight, not a second family.
Signature move: the stock staircase. A product's balance drawn as an orthogonal step chart of its ledger, each step colored and glyphed by movement type; clicking a step reveals that movement. Appears on product detail and as the dashboard's stock value line.
Motion grammar: 160ms ease-out state changes; the active-nav yellow square slides between items; the PDV total ticks when the cart changes. Nothing else moves.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
