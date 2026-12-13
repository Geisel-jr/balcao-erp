import type { FastifyReply } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requirePermission } from '../auth/plugin.js';
import { centsToDecimal, pct, toCsv, type CsvCell } from './csv.js';
import { formatQuery, rangeQuery, todayInStore } from './range.js';
import { abcReport, dashboard, reorderReport, salesReport, valuationReport } from './service.js';

const tags = ['Relatórios'];

function sendCsv(reply: FastifyReply, name: string, headers: string[], rows: CsvCell[][]) {
  return reply
    .header('content-type', 'text/csv; charset=utf-8')
    .header('content-disposition', `attachment; filename="${name}-${todayInStore()}.csv"`)
    .send(toCsv(headers, rows));
}

const rangeWithFormat = z.intersection(rangeQuery, formatQuery);

export const reportRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', app.authenticate);
  app.addHook('preValidation', requirePermission('reports:read'));

  app.get(
    '/dashboard',
    { schema: { tags, summary: 'Indicadores do painel', querystring: rangeQuery } },
    (req) => dashboard(req.query),
  );

  app.get(
    '/sales',
    {
      schema: {
        tags,
        summary: 'Vendas por dia ou mês',
        querystring: z.intersection(
          rangeWithFormat,
          z.object({ groupBy: z.enum(['day', 'month']).default('day') }),
        ),
      },
    },
    async (req, reply) => {
      const report = await salesReport(req.query, req.query.groupBy);
      if (req.query.format !== 'csv') return report;
      return sendCsv(
        reply,
        'vendas',
        [
          'Período',
          'Vendas',
          'Canceladas',
          'Faturamento',
          'Descontos',
          'Custo',
          'Margem',
          'Ticket médio',
        ],
        report.data.map((d) => [
          d.period,
          d.salesCount,
          d.canceledCount,
          centsToDecimal(d.revenueCents),
          centsToDecimal(d.discountCents),
          centsToDecimal(d.costCents),
          centsToDecimal(d.marginCents),
          centsToDecimal(d.averageTicketCents),
        ]),
      );
    },
  );

  app.get(
    '/abc',
    { schema: { tags, summary: 'Curva ABC de produtos', querystring: rangeWithFormat } },
    async (req, reply) => {
      const report = await abcReport(req.query);
      if (req.query.format !== 'csv') return report;
      return sendCsv(
        reply,
        'curva-abc',
        [
          'Classe',
          'SKU',
          'Produto',
          'Categoria',
          'Quantidade',
          'Faturamento',
          'Participação %',
          'Acumulado %',
        ],
        report.data.map((d) => [
          d.class,
          d.sku,
          d.name,
          d.category,
          d.quantity,
          centsToDecimal(d.revenueCents),
          pct(d.share),
          pct(d.cumulativeShare),
        ]),
      );
    },
  );

  app.get(
    '/reorder',
    { schema: { tags, summary: 'Sugestão de reposição', querystring: formatQuery } },
    async (req, reply) => {
      const report = await reorderReport();
      if (req.query.format !== 'csv') return report;
      return sendCsv(
        reply,
        'reposicao',
        [
          'SKU',
          'Produto',
          'Fornecedor',
          'Saldo',
          'Mínimo',
          'Vendido 30d',
          'Dias de cobertura',
          'Sugestão',
          'Custo estimado',
        ],
        report.data.map((d) => [
          d.sku,
          d.name,
          d.supplier,
          d.stockQty,
          d.minStock,
          d.sold30d,
          d.daysOfCover,
          d.suggestedQty,
          centsToDecimal(d.estimatedCostCents),
        ]),
      );
    },
  );

  app.get(
    '/valuation',
    { schema: { tags, summary: 'Valor do estoque por categoria', querystring: formatQuery } },
    async (req, reply) => {
      const report = await valuationReport();
      if (req.query.format !== 'csv') return report;
      return sendCsv(
        reply,
        'valorizacao-estoque',
        [
          'Categoria',
          'Produtos',
          'Unidades',
          'Valor a custo',
          'Valor de venda',
          'Margem potencial',
        ],
        report.data.map((d) => [
          d.name,
          d.products,
          d.units,
          centsToDecimal(d.costValueCents),
          centsToDecimal(d.saleValueCents),
          centsToDecimal(d.potentialMarginCents),
        ]),
      );
    },
  );
};
