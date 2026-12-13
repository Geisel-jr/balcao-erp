/**
 * Grava um vídeo de demonstração do Balcão percorrendo todas as áreas do sistema.
 *
 *   npm run db:demo      recria os dados de demonstração (APAGA o banco de desenvolvimento)
 *   npm run dev          API e web rodando
 *   npm run demo:video   grava media/balcao-demo.webm e, com ffmpeg, media/balcao-demo.mp4
 *
 * Variáveis: BASE_URL (padrão http://localhost:5173), BROWSER_CHANNEL (msedge/chrome),
 * FFMPEG (caminho do executável), HEADLESS=1 (onde o modo sem janela funciona),
 * DEMO_DEBUG=1 (registra API, console e laços de atualização) e DEMO_UNTIL=<cena>
 * (para nessa cena e descarta a gravação, sem tocar no vídeo final).
 */
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  attachDebugLogging,
  createDirector,
  ffmpeg,
  launchBrowser,
  recordingContext,
  wait,
} from './lib/recorder.mjs';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'media');
const RAW = join(OUT, 'raw');
const SIZE = { width: 1440, height: 900 };

let page;
let caption, moveTo, point, click, type, scroll, nav, login, logout, sweep;

// ───────────────────────────────── Roteiro ────────────────────────────────────
async function run() {
  // 1. Abertura
  await page.goto(`${BASE}/login`);
  await page
    .getByRole('heading', { name: 'Contas de demonstração' })
    .waitFor({ timeout: 15_000 })
    .catch(() => {
      throw new Error(
        `A interface não carregou em ${BASE}/login. Reinicie "npm run dev" e tente de novo.`,
      );
    });
  await page.waitForLoadState('networkidle');
  await caption(
    'Balcão · Mini-ERP de estoque e vendas',
    'Demonstração com dados fictícios de um mercadinho de bairro',
  );
  await wait(3500);
  await caption(
    'Quatro perfis de acesso',
    'Administrador, gerente, vendedor e estoquista: cada um vê só o que pode usar',
  );
  await point(page.getByRole('heading', { name: 'Contas de demonstração' }));
  await wait(2200);
  await login('Administrador');
  await page.waitForURL(/\/painel/);

  // 2. Painel
  await caption('Painel', 'Faturamento, vendas, ticket e margem comparados ao período anterior');
  await wait(2500);
  await sweep(page.locator('.recharts-wrapper').first());
  await click(page.getByRole('button', { name: '90 dias' }), 1500);
  await caption(
    'Capital em estoque',
    'O valor do estoque dia a dia, reconstruído a partir do livro-razão',
  );
  await scroll(520);
  await sweep(page.locator('.recharts-wrapper').nth(1), 0.05, 0.95, 0.5, 50);
  await wait(800);
  await caption(
    'O que vende e o que falta',
    'Ranking dos mais vendidos e a lista do que repor agora',
  );
  await scroll(420);
  await wait(2800);
  await scroll(-1200);

  // 3. Caixa
  await nav('Caixa (PDV)');
  await caption('Caixa (PDV)', 'Feito para o teclado e o leitor de código de barras');
  const entry = page.getByLabel('Código de barras, SKU ou nome do produto');
  await type(entry, 'arroz branco');
  await wait(900);
  await entry.press('Enter');
  await wait(600);
  await caption('Quantidade antes do código', 'Digite 6* e o produto: seis unidades de uma vez');
  await type(entry, '6*refrigerante cola');
  await wait(900);
  await entry.press('Enter');
  await wait(700);
  const feijao = await page.request.get(
    `${BASE}/api/products?search=feij%C3%A3o%20carioca&pageSize=1`,
  );
  const barcode = (await feijao.json()).data[0]?.barcode;
  if (barcode) {
    await caption(
      'Leitor de código de barras',
      'O leitor digita o EAN e tecla Enter, como no balcão',
    );
    await type(entry, barcode, 18);
    await entry.press('Enter');
    await wait(900);
  }
  await caption(
    'Pagamento em dinheiro',
    'Alt+4 escolhe dinheiro; o troco aparece enquanto se digita',
  );
  await page.keyboard.press('Alt+4');
  await wait(500);
  await type(page.getByLabel('Valor recebido'), '100');
  await wait(1600);
  await caption(
    'F9 finaliza a venda',
    'Estoque baixado, preço e custo guardados na venda, tudo numa transação',
  );
  await page.keyboard.press('F9');
  await page.getByRole('dialog').waitFor();
  await wait(2800);
  await click(page.getByRole('dialog').getByRole('button', { name: 'Ver venda' }), 1200);

  // 4. Cancelamento
  await caption(
    'Cancelamento com motivo',
    'Os itens voltam ao estoque e a venda continua no histórico, marcada',
  );
  await wait(1800);
  await click(page.getByRole('button', { name: 'Cancelar venda' }), 600);
  await type(page.getByLabel('Motivo do cancelamento'), 'Cliente desistiu no caixa', 55);
  await wait(400);
  await click(page.getByRole('dialog').getByRole('button', { name: 'Cancelar venda' }), 2600);

  // 5. Produtos e escada de estoque
  await nav('Produtos');
  await caption('Produtos', 'Busca por nome, SKU ou código de barras; saldo e margem de cada item');
  await wait(1500);
  await type(page.getByLabel('Buscar por nome, SKU ou código de barras'), 'café');
  await wait(1400);
  await click(page.getByRole('link', { name: 'Café Torrado e Moído 500g' }), 1500);
  await caption(
    'Escada de estoque',
    'Cada degrau é um movimento do livro-razão: compra, venda, ajuste ou perda',
  );
  await scroll(260);
  await wait(1500);
  const legend = page.getByRole('group', { name: 'Destacar tipo de movimento' });
  await click(legend.getByRole('button', { name: /Vendas/ }), 1600);
  await click(legend.getByRole('button', { name: /Entradas/ }), 1600);
  await click(legend.getByRole('button', { name: /Entradas/ }), 600);
  await sweep(page.locator('.recharts-wrapper').first(), 0.55, 0.97, 0.45, 60);
  await wait(1500);
  await caption(
    'Nada se apaga',
    'Movimentos não podem ser editados nem excluídos: o banco de dados recusa',
  );
  await scroll(500);
  await wait(2600);

  // 6. Entrada de mercadoria
  await nav('Entradas');
  await caption(
    'Entrada de mercadoria',
    'A nota do fornecedor soma ao estoque e recalcula o custo médio',
  );
  await wait(1600);
  await click(page.getByRole('button', { name: 'Lançar entrada' }), 1000);
  await point(page.getByLabel('Fornecedor'));
  await page
    .getByLabel('Fornecedor')
    .selectOption({ label: 'Atacadão Nordeste Distribuidora Ltda' });
  await wait(500);
  await type(page.getByLabel('Número da nota fiscal'), '458213', 60);
  const picker = page.getByRole('combobox', { name: 'Adicionar produto' });
  await type(picker, 'café torrado');
  await wait(1100);
  await picker.press('Enter');
  await wait(700);
  const qty = page.getByLabel('Quantidade de Café Torrado e Moído 500g');
  await click(qty, 150);
  await qty.fill('');
  await qty.pressSequentially('48', { delay: 90 });
  const cost = page.getByLabel('Custo unitário de Café Torrado e Moído 500g');
  await click(cost, 150);
  await cost.fill('');
  await cost.pressSequentially('15,20', { delay: 90 });
  await caption(
    'Custo médio antes de lançar',
    'A prévia usa o mesmo cálculo do servidor, arredondado ao centavo',
  );
  await point(page.getByText('Custo médio depois'));
  await wait(2600);
  await click(page.getByRole('button', { name: 'Lançar entrada' }), 1800);
  await caption('O degrau novo', 'A entrada aparece na hora no livro-razão do produto');
  await click(page.getByRole('link', { name: 'Café Torrado e Moído 500g' }), 1500);
  await scroll(260);
  await sweep(page.locator('.recharts-wrapper').first(), 0.8, 0.99, 0.3, 30);
  await wait(2200);

  // 7. Relatórios
  await nav('Relatórios');
  await click(page.getByRole('tab', { name: 'Curva ABC' }), 1500);
  await caption('Curva ABC', 'Quais produtos fazem 80% do faturamento e quais são a cauda longa');
  await sweep(page.locator('.recharts-wrapper').first(), 0.03, 0.97, 0.4, 70);
  await wait(1200);
  await click(page.getByRole('tab', { name: 'Reposição' }), 1500);
  await caption(
    'Sugestão de reposição',
    'Quanto comprar para cobrir 30 dias de venda, e quanto vai custar',
  );
  await wait(2200);
  const download = page.waitForEvent('download');
  await click(page.getByRole('button', { name: 'Exportar CSV' }), 300);
  await download;
  await caption(
    'Exportação CSV',
    'Pronta para o Excel em português: ponto e vírgula, vírgula decimal e acentos',
  );
  await wait(2600);

  // 8. Permissões
  await nav('Perfis de acesso');
  await caption(
    'Permissões como dados',
    'A matriz é editável; tirar uma permissão vale na próxima ação do usuário',
  );
  await wait(2000);
  const sellPermission = page.getByLabel('Vender no PDV para Vendedor');
  await click(sellPermission, 900);
  await click(page.getByRole('button', { name: /Salvar 1 perfil/ }), 1600);
  await logout();
  await login('Vendedor');
  await caption('A visão do vendedor', 'Sem a permissão, o Caixa some do menu');
  await point(page.getByRole('navigation', { name: 'Principal' }));
  await wait(2600);
  await page.goto(`${BASE}/pdv`);
  await caption(
    'E a tela recusa o acesso',
    'A API também responde 403: o menu é conveniência, a regra está no servidor',
  );
  await wait(3000);
  await logout();
  await caption('Devolvendo a permissão', '');
  await login('Administrador');
  await nav('Perfis de acesso');
  await click(page.getByLabel('Vender no PDV para Vendedor'), 500);
  await click(page.getByRole('button', { name: /Salvar 1 perfil/ }), 1200);

  // 9. Auditoria
  await nav('Auditoria');
  await caption(
    'Auditoria',
    'Tudo o que foi feito nesta demonstração: quem, o quê, quando e de onde',
  );
  await wait(2200);
  await click(page.getByRole('button', { name: /Detalhes/ }).first(), 2600);

  // 10. Encerramento
  await nav('Painel');
  await caption(
    'github.com/Geisel-jr/balcao-erp',
    'TypeScript · Fastify · Prisma · PostgreSQL · React · Tailwind',
  );
  await moveTo(SIZE.width - 60, SIZE.height - 60, 30);
  await wait(4500);
}

// ───────────────────────────────── Execução ───────────────────────────────────
await rm(RAW, { recursive: true, force: true });
await mkdir(RAW, { recursive: true });

const health = await fetch(`${BASE}/api/health`).catch(() => null);
if (!health?.ok) {
  console.error(
    `A API não respondeu em ${BASE}/api/health. Rode "npm run dev" (e "npm run db:demo" antes de gravar).`,
  );
  process.exit(1);
}

const browser = await launchBrowser();
const context = await recordingContext(browser, { viewport: SIZE, dir: RAW, layout: 'desktop' });
page = await context.newPage();
attachDebugLogging(page, BASE);
({ caption, moveTo, point, click, type, scroll, nav, login, logout, sweep } = createDirector(page));

try {
  await run();
} catch (err) {
  if (err.message !== 'DEMO_UNTIL') throw err;
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (process.env.DEMO_UNTIL) {
    // Rodada de diagnóstico: descarta a gravação parcial e preserva o vídeo final.
    await rm(RAW, { recursive: true, force: true });
    console.log('DEMO_UNTIL: gravação parcial descartada.');
    process.exit(0);
  }
  const webm = join(OUT, 'balcao-demo.webm');
  await rm(webm, { force: true });
  await rename(await video.path(), webm);
  await rm(RAW, { recursive: true, force: true });
  console.log(`✓ ${webm}`);

  const mp4 = join(OUT, 'balcao-demo.mp4');
  const args = [
    '-i',
    webm,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
  ];
  if (ffmpeg([...args, '-movflags', '+faststart', '-an', mp4])) console.log(`✓ ${mp4}`);
  else console.log('ffmpeg não encontrado ou falhou: o vídeo ficou só em WebM. Defina FFMPEG.');
}
