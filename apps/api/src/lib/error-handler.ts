import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { Prisma } from '../generated/prisma/client.js';
import { AppError, type ErrorCode } from './errors.js';

const STATUS_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'RATE_LIMITED',
};

const toPath = (instancePath: string) => instancePath.replace(/^\//, '').replaceAll('/', '.');

/** Converte qualquer erro no formato `{ error: { code, message, details? } }`. */
export function registerErrorHandling(app: FastifyInstance) {
  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } }),
  );

  app.setErrorHandler((error: FastifyError, req, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION',
          message: 'Dados inválidos.',
          details: error.validation.map((v) => ({
            path: toPath(v.instancePath),
            message: v.message,
          })),
        },
      });
    }

    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details },
      });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const target = (error.meta?.target ?? error.meta?.driverAdapterError) as unknown;
        return reply.status(409).send({
          error: {
            code: 'CONFLICT',
            message: 'Já existe um registro com esses dados.',
            details: { target },
          },
        });
      }
      if (error.code === 'P2025') {
        return reply
          .status(404)
          .send({ error: { code: 'NOT_FOUND', message: 'Registro não encontrado.' } });
      }
      if (error.code === 'P2003') {
        return reply.status(409).send({
          error: { code: 'CONFLICT', message: 'Registro está em uso ou referência inválida.' },
        });
      }
    }

    const status = error.statusCode ?? 500;
    if (status < 500) {
      return reply.status(status).send({
        error: {
          code: STATUS_CODES[status] ?? 'VALIDATION',
          message: status === 429 ? 'Muitas tentativas. Aguarde um instante.' : error.message,
        },
      });
    }

    req.log.error({ err: error }, 'erro não tratado');
    return reply
      .status(500)
      .send({ error: { code: 'INTERNAL', message: 'Erro interno. Tente novamente.' } });
  });
}
