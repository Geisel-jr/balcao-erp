import type { FastifyRequest } from 'fastify';
import { Prisma } from '../../generated/prisma/client.js';
import { type prisma, type Tx } from '../../lib/prisma.js';

export interface Actor {
  id: string;
  ip?: string;
}

export const actorOf = (req: FastifyRequest): Actor => ({ id: req.auth.id, ip: req.ip });

/** Grava uma linha na trilha de auditoria (na mesma transação, quando houver). */
export async function audit(
  db: Tx | typeof prisma,
  actor: Actor | null,
  action: string,
  entity: string,
  entityId: string | null,
  data?: unknown,
  /** Data do evento; só a carga histórica (seed) informa. */
  at?: Date,
) {
  await db.auditLog.create({
    data: {
      userId: actor?.id ?? null,
      ip: actor?.ip ?? null,
      action,
      entity,
      entityId,
      data:
        data === undefined
          ? Prisma.DbNull
          : (JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue),
      ...(at && { createdAt: at }),
    },
  });
}
