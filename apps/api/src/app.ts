import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loadConfig } from './config.js';
import { registerErrorHandling } from './lib/error-handler.js';
import { auditRoutes } from './modules/audit/routes.js';
import { authPlugin } from './modules/auth/plugin.js';
import { authRoutes } from './modules/auth/routes.js';
import { categoryRoutes } from './modules/categories/routes.js';
import { productRoutes } from './modules/products/routes.js';
import { purchaseRoutes } from './modules/purchases/routes.js';
import { reportRoutes } from './modules/reports/routes.js';
import { roleRoutes } from './modules/roles/routes.js';
import { saleRoutes } from './modules/sales/routes.js';
import { stockRoutes } from './modules/stock/routes.js';
import { supplierRoutes } from './modules/suppliers/routes.js';
import { userRoutes } from './modules/users/routes.js';

z.config(z.locales.pt());

export interface BuildAppOptions {
  logger?: boolean;
}

export async function buildApp(opts: BuildAppOptions = {}) {
  const config = loadConfig();
  const app = Fastify({
    logger: opts.logger ?? false,
    // Confia só nos N saltos de proxy configurados (padrão: nenhum).
    trustProxy: (_addr: string, hop: number) => hop < config.TRUST_PROXY_HOPS,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  await app.register(helmet, { contentSecurityPolicy: false });

  if (config.NODE_ENV !== 'test') {
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'Balcão API',
          description: 'API do Mini-ERP de estoque e vendas. Autenticação por cookie httpOnly.',
          version: '1.0.0',
        },
      },
      transform: jsonSchemaTransform,
    });
    await app.register(swaggerUi, { routePrefix: '/api/docs' });
  }

  await app.register(authPlugin);

  app.get('/api/health', { schema: { hide: true } }, () => ({ status: 'ok' }));
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(categoryRoutes, { prefix: '/api/categories' });
  await app.register(supplierRoutes, { prefix: '/api/suppliers' });
  await app.register(productRoutes, { prefix: '/api/products' });
  await app.register(stockRoutes, { prefix: '/api/stock' });
  await app.register(purchaseRoutes, { prefix: '/api/purchases' });
  await app.register(saleRoutes, { prefix: '/api/sales' });
  await app.register(reportRoutes, { prefix: '/api/reports' });
  await app.register(userRoutes, { prefix: '/api/users' });
  await app.register(roleRoutes, { prefix: '/api' });
  await app.register(auditRoutes, { prefix: '/api/audit' });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
