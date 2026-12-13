import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import fp from 'fastify-plugin';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { loadConfig } from '../../config.js';
import { forbidden, unauthenticated } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import type { PermissionKey } from './permissions.js';

export const AUTH_COOKIE = 'balcao_token';
export const SESSION_SECONDS = 8 * 60 * 60;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: { id: string; name: string; label: string };
  permissions: Set<string>;
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    auth: AuthUser;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
  }
}

export async function loadAuthUser(userId: string): Promise<AuthUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: { include: { permissions: { select: { permissionKey: true } } } } },
  });
  if (!user || !user.active) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: { id: user.role.id, name: user.role.name, label: user.role.label },
    permissions: new Set(user.role.permissions.map((p) => p.permissionKey)),
  };
}

export const authPlugin = fp(async (app) => {
  const config = loadConfig();

  await app.register(cookie);
  await app.register(jwt, {
    secret: config.JWT_SECRET,
    cookie: { cookieName: AUTH_COOKIE, signed: false },
    sign: { expiresIn: SESSION_SECONDS },
  });
  await app.register(rateLimit, { global: false });

  app.decorateRequest('auth', null as unknown as AuthUser);

  // Permissões lidas do banco a cada requisição: mudar um perfil vale na hora.
  app.decorate('authenticate', async (req: FastifyRequest) => {
    let payload: { sub: string };
    try {
      payload = await req.jwtVerify<{ sub: string }>({ onlyCookie: true });
    } catch {
      throw unauthenticated();
    }
    const user = await loadAuthUser(payload.sub);
    if (!user) throw unauthenticated();
    req.auth = user;
  });
});

/** preHandler: exige ao menos uma das permissões informadas. */
export function requirePermission(...keys: PermissionKey[]) {
  return async (req: FastifyRequest) => {
    if (!req.auth) throw unauthenticated();
    if (!keys.some((k) => req.auth.permissions.has(k))) throw forbidden();
  };
}

export const can = (req: FastifyRequest, key: PermissionKey) => req.auth.permissions.has(key);
