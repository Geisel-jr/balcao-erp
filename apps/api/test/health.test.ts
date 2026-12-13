import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { buildApp } from '../src/app.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
  // rota só de teste para exercitar o tratamento de validação
  app.post(
    '/api/__echo',
    { schema: { body: z.object({ qty: z.number().int().positive() }) } },
    (req) => req.body,
  );
  await app.ready();
});
afterAll(() => app.close());

describe('núcleo da API', () => {
  it('GET /api/health responde ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('rota inexistente devolve 404 no formato de erro padrão', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nao-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('falha de validação devolve 400 VALIDATION com detalhes', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/__echo', payload: { qty: -2 } });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error.code).toBe('VALIDATION');
    expect(body.error.details[0].path).toBe('qty');
  });
});
