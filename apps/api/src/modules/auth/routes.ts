import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loadConfig } from '../../config.js';
import { AppError, badRequest } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { audit } from '../audit/log.js';
import { hashPassword, verifyPassword } from './password.js';
import { AUTH_COOKIE, SESSION_SECONDS, loadAuthUser, type AuthUser } from './plugin.js';

const INVALID_LOGIN = 'E-mail ou senha inválidos.';
// Hash fixo para gastar o mesmo tempo quando o e-mail não existe (evita enumeração).
const DUMMY_HASH = await hashPassword('usuario-inexistente');

export const serializeUser = (u: AuthUser) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  permissions: [...u.permissions].sort(),
});

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  const config = loadConfig();

  app.post(
    '/login',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        tags: ['Autenticação'],
        summary: 'Entrar',
        body: z.object({
          email: z.string().trim().toLowerCase().pipe(z.email()),
          password: z.string().min(1).max(200),
        }),
      },
    },
    async (req, reply) => {
      const { email, password } = req.body;
      const user = await prisma.user.findUnique({ where: { email } });
      const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok || !user.active) throw new AppError(401, 'UNAUTHENTICATED', INVALID_LOGIN);

      await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
      await audit(prisma, { id: user.id, ip: req.ip }, 'auth.login', 'user', user.id);
      const authUser = (await loadAuthUser(user.id))!;
      const token = await reply.jwtSign({ sub: user.id });

      reply.setCookie(AUTH_COOKIE, token, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: config.COOKIE_SECURE,
        maxAge: SESSION_SECONDS,
      });
      return { user: serializeUser(authUser) };
    },
  );

  app.post(
    '/logout',
    { schema: { tags: ['Autenticação'], summary: 'Sair' } },
    async (_req, reply) => {
      reply.clearCookie(AUTH_COOKIE, { path: '/' });
      return reply.status(204).send();
    },
  );

  const privateRoutes: FastifyPluginAsyncZod = async (priv) => {
    priv.addHook('onRequest', priv.authenticate);

    priv.get(
      '/me',
      { schema: { tags: ['Autenticação'], summary: 'Usuário da sessão' } },
      (req) => ({
        user: serializeUser(req.auth),
      }),
    );

    priv.put(
      '/password',
      {
        schema: {
          tags: ['Autenticação'],
          summary: 'Trocar a própria senha',
          body: z.object({
            currentPassword: z.string().min(1),
            newPassword: z
              .string()
              .min(8, 'A nova senha precisa ter ao menos 8 caracteres')
              .max(200),
          }),
        },
      },
      async (req, reply) => {
        const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth.id } });
        if (!(await verifyPassword(req.body.currentPassword, user.passwordHash))) {
          throw badRequest('Senha atual incorreta.');
        }
        await prisma.user.update({
          where: { id: user.id },
          data: { passwordHash: await hashPassword(req.body.newPassword) },
        });
        return reply.status(204).send();
      },
    );
  };
  await app.register(privateRoutes);
};
