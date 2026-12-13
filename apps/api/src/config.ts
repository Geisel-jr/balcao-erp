import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(3333),
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter ao menos 32 caracteres'),
  /** Envia o cookie só por HTTPS. Ligue em produção atrás de TLS. */
  COOKIE_SECURE: z.stringbool().default(false),
  /**
   * Quantos proxies à frente da API são confiáveis para X-Forwarded-For.
   * 0 (padrão) ignora o cabeçalho: sem proxy, qualquer cliente poderia forjá-lo
   * e fugir do limite de tentativas de login. No Docker vale 1 (o nginx).
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});

export type Config = z.infer<typeof envSchema>;

let cached: Config | undefined;

export function loadConfig(): Config {
  cached ??= envSchema.parse(process.env);
  return cached;
}
