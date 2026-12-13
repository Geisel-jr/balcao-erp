import { defineConfig } from 'prisma/config';

try {
  process.loadEnvFile('.env');
} catch {
  // Sem .env: as variáveis vêm do ambiente (Docker, CI).
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // `prisma generate` não conecta ao banco; o valor reserva só existe para a geração
    // do client rodar sem .env (build do Docker, instalação no CI). Migrar sem a
    // variável falha ao conectar, como deve.
    url: process.env.DATABASE_URL ?? 'postgresql://sem-banco@localhost:1/apenas-generate',
  },
});
