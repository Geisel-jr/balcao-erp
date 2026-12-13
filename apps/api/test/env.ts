try {
  process.loadEnvFile(new URL('../.env', import.meta.url));
} catch {
  // CI: variáveis vêm do ambiente
}

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://balcao:balcao@127.0.0.1:5433/balcao_test';
