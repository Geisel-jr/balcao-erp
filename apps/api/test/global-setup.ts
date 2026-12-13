import { execSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './env.js';

export default function setup() {
  execSync('npx prisma migrate deploy', {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });
}
