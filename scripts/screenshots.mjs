/**
 * Gera as capturas de tela do README a partir do app rodando.
 *   BASE_URL=http://localhost:8080 npm run screenshots
 * Usa o Chrome ou o Edge já instalados (sem baixar navegador).
 * HEADED=1 abre a janela (útil onde o modo headless não captura).
 */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = new URL('../docs/screenshots/', import.meta.url);
const channel = process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel, headless: !process.env.HEADED });

async function session(email, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({
    viewport,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('balcao123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return { context, page };
}

const shot = async (page, name) => {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  await page.screenshot({
    path: new URL(`${name}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1'),
  });
  console.log(`✓ ${name}.png`);
};

// Login
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await shot(page, '01-login');
  await context.close();
}

const { context, page } = await session('admin@balcao.dev');

await page.goto(`${BASE}/painel`);
await shot(page, '02-painel');

await page.goto(`${BASE}/produtos`);
await page.getByRole('link', { name: 'Café Torrado e Moído 500g' }).click();
await page.waitForSelector('text=Escada de estoque');
await shot(page, '03-produto-escada-de-estoque');

await page.goto(`${BASE}/pdv`);
const entry = page.getByLabel('Código de barras, SKU ou nome do produto');
for (const term of ['arroz branco', '6*refrigerante cola', 'feijão carioca', '2*leite integral']) {
  await entry.fill(term);
  await page.waitForTimeout(500);
  await entry.press('Enter');
  await page.waitForTimeout(250);
}
await page.getByText('Dinheiro', { exact: true }).click();
await page.getByLabel('Valor recebido').fill('150');
await shot(page, '04-caixa-pdv');

await page.goto(`${BASE}/relatorios?aba=abc`);
await shot(page, '05-curva-abc');

await page.goto(`${BASE}/perfis`);
await shot(page, '06-matriz-de-permissoes');

await page.goto(`${BASE}/movimentacoes`);
await shot(page, '07-livro-razao');

await context.close();

// Celular
{
  const { context: mobile, page: m } = await session('gerente@balcao.dev', {
    width: 390,
    height: 844,
  });
  await m.goto(`${BASE}/painel`);
  await shot(m, '08-painel-celular');
  await mobile.close();
}

await browser.close();
