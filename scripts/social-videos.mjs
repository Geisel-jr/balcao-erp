/**
 * Vídeos para redes sociais a partir do Balcão rodando.
 *
 *   npm run db:demo        recria os dados de demonstração (APAGA o banco de desenvolvimento)
 *   npm run dev            API e web rodando
 *   npm run social:videos  grava e monta tudo em media/social/
 *
 * Instagram (1080×1920): quatro clipes no layout de celular, cada um com cartão de título
 * e cartão final com o link, e um Reel com os quatro. LinkedIn (1920×1080): um vídeo de
 * cerca de um minuto no layout de desktop. Requer ffmpeg (variável FFMPEG ou no PATH).
 *
 * SOCIAL_ONLY=instagram|linkedin grava só um dos formatos.
 */
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playCard } from './lib/cards.mjs';
import {
  attachDebugLogging,
  createDirector,
  ffmpeg,
  launchBrowser,
  probeDuration,
  recordingContext,
  signIn,
  wait,
} from './lib/recorder.mjs';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'media', 'social');
const RAW = join(OUT, 'raw');
const ADMIN = 'admin@balcao.dev';
const LINK = 'github.com/Geisel-jr/balcao-erp';
const STACK = 'TypeScript · Fastify · Prisma · PostgreSQL · React';

const FORMATS = {
  vertical: { viewport: { width: 540, height: 960 }, scale: 2, mobile: true, layout: 'vertical' },
  wide: { viewport: { width: 1280, height: 720 }, scale: 1.5, mobile: false, layout: 'wide' },
};

// ─────────────────────────────── Gravação ─────────────────────────────────────
let counter = 0;

/** Grava uma cena do app. Devolve o arquivo e quanto cortar do início (página carregando). */
async function recordScene(browser, format, name, { start, as = ADMIN }, scene) {
  const fmt = FORMATS[format];
  const context = await recordingContext(browser, { ...fmt, dir: RAW });
  await signIn(context, BASE, as);
  const page = await context.newPage();
  attachDebugLogging(page, BASE);
  const t0 = Date.now();
  await page.goto(`${BASE}${start}`);
  await page.waitForLoadState('networkidle');
  await wait(300);
  const trim = (Date.now() - t0) / 1000;
  const d = createDirector(page, { mobile: fmt.mobile });
  const video = page.video();
  try {
    await scene(page, d, context);
  } finally {
    await context.close();
  }
  const file = join(RAW, `${String(++counter).padStart(2, '0')}-${name}.webm`);
  await rename(await video.path(), file);
  console.log(`  cena gravada: ${name}`);
  return { file, trim };
}

async function recordCard(browser, format, name, card, seconds) {
  const context = await recordingContext(browser, { ...FORMATS[format], dir: RAW });
  const path = await playCard(context, { ...card, format }, seconds);
  await context.close();
  const file = join(RAW, `${String(++counter).padStart(2, '0')}-${name}.webm`);
  await rename(path, file);
  return { file, trim: 0.15 };
}

/** Devolve ao Vendedor a permissão de vender (as cenas de permissões a retiram). */
async function restoreSellerSales(browser) {
  const context = await browser.newContext();
  await signIn(context, BASE, ADMIN);
  const roles = await (await context.request.get(`${BASE}/api/roles`)).json();
  const seller = roles.data.find((r) => r.name === 'SELLER');
  if (seller && !seller.permissions.includes('sales:create')) {
    await context.request.put(`${BASE}/api/roles/${seller.id}/permissions`, {
      data: { keys: [...seller.permissions, 'sales:create'] },
    });
  }
  await context.close();
}

async function barcodeOf(page, search) {
  const res = await page.request.get(
    `${BASE}/api/products?search=${encodeURIComponent(search)}&pageSize=1`,
  );
  return (await res.json()).data[0]?.barcode;
}

// ──────────────────────────────── Cenas ───────────────────────────────────────
async function scenePos(page, d, { wide }) {
  const entry = page.getByLabel('Código de barras, SKU ou nome do produto');
  await d.caption('Busca por nome', 'Digite e tecle Enter');
  await d.type(entry, 'arroz branco', 55);
  await wait(700);
  await entry.press('Enter');
  await wait(400);
  await d.caption('Seis de uma vez', 'A quantidade vem antes: 6*produto');
  await d.type(entry, '6*refrigerante cola', 50);
  await wait(700);
  await entry.press('Enter');
  await wait(400);
  const barcode = await barcodeOf(page, 'feijão carioca');
  await d.caption('Leitor de código de barras', 'O leitor digita o EAN e tecla Enter');
  await d.type(entry, barcode, 15);
  await entry.press('Enter');
  await wait(600);
  await d.caption('Troco na hora', 'Pagamento em dinheiro');
  if (wide) await page.keyboard.press('Alt+4');
  else await d.click(page.getByText('Dinheiro', { exact: true }), 300);
  await d.type(page.getByLabel('Valor recebido'), '100', 90);
  await wait(1200);
  await d.caption('Venda registrada', 'Estoque baixado na mesma transação');
  if (wide) await page.keyboard.press('F9');
  else await d.click(page.getByRole('button', { name: /Finalizar venda/ }), 200);
  await page.getByRole('dialog').waitFor();
  await wait(2400);
}

async function sceneStaircase(page, d) {
  await d.type(page.getByLabel('Buscar por nome, SKU ou código de barras'), 'café', 60);
  await wait(1100);
  await d.click(page.getByRole('link', { name: 'Café Torrado e Moído 500g' }), 1200);
  await d.caption('Escada de estoque', 'Cada degrau é um movimento do livro-razão');
  await d.point(page.getByRole('heading', { name: 'Escada de estoque' }));
  await wait(1400);
  const legend = page.getByRole('group', { name: 'Destacar tipo de movimento' });
  await d.caption('Vendas em destaque', 'Cor e forma dizem o tipo de movimento');
  await d.click(legend.getByRole('button', { name: /Vendas/ }), 1500);
  await d.caption('Entradas em destaque', 'Compras sobem o saldo e recalculam o custo médio');
  await d.click(legend.getByRole('button', { name: /Entradas/ }), 1500);
  await d.click(legend.getByRole('button', { name: /Entradas/ }), 300);
  await d.sweep(page.locator('.recharts-wrapper').first(), 0.5, 0.97, 0.4, 45);
  await d.caption('Nada se apaga', 'O banco de dados recusa editar o histórico');
  await wait(2200);
}

async function sceneDashboard(page, d, { wide }) {
  await d.caption('O painel da loja', 'Faturamento e margem contra o período anterior');
  await wait(2000);
  if (wide) {
    await d.sweep(page.locator('.recharts-wrapper').first(), 0.05, 0.95, 0.55, 40);
  } else {
    await d.scroll(420);
    await wait(900);
  }
  await d.caption('Capital em estoque', 'O valor do estoque dia a dia');
  await d.point(page.getByRole('heading', { name: 'Capital em estoque' }));
  await wait(wide ? 1600 : 2200);
  if (!wide) {
    await d.caption('O que repor agora', 'E os produtos que mais vendem');
    await d.point(page.getByRole('heading', { name: /Repor agora/ }));
    await wait(2400);
  }
}

async function scenePermissions(page, d, { wide }) {
  await d.caption('Permissões que valem na hora', 'Tirando do Vendedor o acesso ao caixa');
  await wait(1200);
  await d.click(page.getByLabel('Vender no PDV para Vendedor'), 700);
  await d.click(page.getByRole('button', { name: /Salvar 1 perfil/ }), 1200);
  await d.logout();
  await d.caption('Agora como vendedor', '');
  await d.login('Vendedor');
  if (wide) {
    await d.caption('O caixa sumiu do menu', 'E a tela recusa o acesso');
    await d.point(page.getByRole('navigation', { name: 'Principal' }));
    await wait(1500);
  } else {
    await d.caption('O caixa sumiu do menu', '');
    await d.click(page.getByRole('button', { name: 'Abrir menu' }), 1800);
    await d.click(page.getByRole('button', { name: 'Fechar menu' }).last(), 300);
  }
  await page.goto(`${BASE}/pdv`);
  await d.caption('Acesso recusado', 'A regra está no servidor: a API responde 403');
  await wait(2600);
}

async function scenePurchase(page, d) {
  await d.caption('Entrada de mercadoria', 'A nota soma ao estoque e recalcula o custo médio');
  await d.point(page.getByLabel('Fornecedor'));
  await page
    .getByLabel('Fornecedor')
    .selectOption({ label: 'Atacadão Nordeste Distribuidora Ltda' });
  const picker = page.getByRole('combobox', { name: 'Adicionar produto' });
  await d.type(picker, 'café torrado', 50);
  await wait(900);
  await picker.press('Enter');
  await wait(500);
  const qty = page.getByLabel('Quantidade de Café Torrado e Moído 500g');
  await d.click(qty, 100);
  await qty.fill('');
  await qty.pressSequentially('48', { delay: 80 });
  const cost = page.getByLabel('Custo unitário de Café Torrado e Moído 500g');
  await d.click(cost, 100);
  await cost.fill('');
  await cost.pressSequentially('15,20', { delay: 80 });
  await d.caption('Custo médio antes de lançar', 'Mesmo cálculo do servidor, ao centavo');
  await d.point(page.getByText('Custo médio depois'));
  await wait(2000);
  await d.click(page.getByRole('button', { name: 'Lançar entrada' }), 1800);
}

async function sceneAbc(page, d) {
  await d.caption('Curva ABC', 'Quem faz 80% do faturamento');
  await wait(600);
  await d.sweep(page.locator('.recharts-wrapper').first(), 0.03, 0.97, 0.4, 50);
  await wait(800);
}

async function sceneAudit(page, d) {
  await d.caption('Auditoria', 'Quem fez o quê, quando e de onde');
  await wait(1000);
  await d.click(page.getByRole('button', { name: /Detalhes/ }).first(), 2200);
}

// ─────────────────────────────── Montagem ─────────────────────────────────────
const FADE = 0.35;

/** Emenda os trechos com transições e grava MP4 H.264 com faixa de áudio silenciosa. */
function assemble(parts, out, { width, height }) {
  const inputs = [];
  const filters = [];
  let total = 0;
  const durations = parts.map((p) => Math.max(0.5, probeDuration(p.file) - p.trim));
  parts.forEach((p, i) => {
    inputs.push('-ss', p.trim.toFixed(2), '-i', p.file);
    filters.push(
      `[${i}:v]fps=30,scale=${width}:${height}:flags=lanczos,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v${i}]`,
    );
  });
  let last = 'v0';
  total = durations[0];
  for (let i = 1; i < parts.length; i++) {
    const offset = (total - FADE).toFixed(2);
    filters.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${offset}[x${i}]`);
    last = `x${i}`;
    total = total + durations[i] - FADE;
  }
  inputs.push(
    '-f',
    'lavfi',
    '-t',
    total.toFixed(2),
    '-i',
    'anullsrc=channel_layout=stereo:sample_rate=48000',
  );
  const ok = ffmpeg([
    ...inputs,
    '-filter_complex',
    filters.join(';'),
    '-map',
    `[${last}]`,
    '-map',
    `${parts.length}:a`,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '18',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-shortest',
    '-movflags',
    '+faststart',
    out,
  ]);
  if (!ok) throw new Error(`ffmpeg falhou ao montar ${out}`);
  console.log(`✓ ${out} (${total.toFixed(1)} s)`);
}

function cover(cardPart, out) {
  ffmpeg(['-sseof', '-0.2', '-i', cardPart.file, '-frames:v', '1', out]);
  console.log(`✓ ${out}`);
}

// ──────────────────────────────── Roteiros ────────────────────────────────────
async function instagram() {
  console.log('Instagram (1080×1920)…');
  const browser = await launchBrowser({ scale: FORMATS.vertical.scale });
  const card = (name, title, subtitle, seconds = 2.4) =>
    recordCard(browser, 'vertical', name, { title, subtitle }, seconds);
  const end = () =>
    recordCard(
      browser,
      'vertical',
      'fim',
      {
        title: 'Código aberto',
        subtitle: 'Mini-ERP de estoque e vendas',
        link: LINK,
        footer: STACK,
      },
      3.2,
    );
  try {
    const clips = [
      {
        slug: '01-caixa',
        title: await card(
          't-caixa',
          'Caixa em 15 segundos',
          'Leitor de código, seis de uma vez e troco na hora',
        ),
        body: await recordScene(browser, 'vertical', 'caixa', { start: '/pdv' }, (p, d) =>
          scenePos(p, d, { wide: false }),
        ),
      },
      {
        slug: '02-escada-de-estoque',
        title: await card(
          't-escada',
          'Escada de estoque',
          'O saldo desenhado movimento por movimento',
        ),
        body: await recordScene(
          browser,
          'vertical',
          'escada',
          { start: '/produtos' },
          sceneStaircase,
        ),
      },
      {
        slug: '03-painel',
        title: await card(
          't-painel',
          'O painel da loja',
          'Faturamento, margem e o que repor, no celular',
        ),
        body: await recordScene(browser, 'vertical', 'painel', { start: '/painel' }, (p, d) =>
          sceneDashboard(p, d, { wide: false }),
        ),
      },
      {
        slug: '04-permissoes',
        title: await card(
          't-permissoes',
          'Permissões que valem na hora',
          'Tirou o acesso, o vendedor perde na próxima ação',
        ),
        body: await recordScene(browser, 'vertical', 'permissoes', { start: '/perfis' }, (p, d) =>
          scenePermissions(p, d, { wide: false }),
        ),
      },
    ];
    await restoreSellerSales(browser);
    const outro = await end();
    const intro = await card(
      't-reel',
      'Balcão: estoque e vendas para o comércio do bairro',
      'Um mini-ERP completo, do caixa aos relatórios',
      3.2,
    );

    const dir = join(OUT, 'instagram');
    await mkdir(dir, { recursive: true });
    const size = { width: 1080, height: 1920 };
    for (const c of clips) assemble([c.title, c.body, outro], join(dir, `${c.slug}.mp4`), size);
    assemble(
      [intro, ...clips.flatMap((c) => [c.title, c.body]), outro],
      join(dir, 'reel-balcao.mp4'),
      size,
    );
    cover(intro, join(dir, 'capa.png'));
  } finally {
    await restoreSellerSales(browser).catch(() => undefined);
    await browser.close();
  }
}

async function linkedin() {
  console.log('LinkedIn (1920×1080)…');
  const browser = await launchBrowser({ scale: FORMATS.wide.scale });
  try {
    const intro = await recordCard(
      browser,
      'wide',
      'l-intro',
      {
        title: 'Balcão: estoque e vendas para o comércio do bairro',
        subtitle: 'Mini-ERP com livro-razão imutável, caixa, relatórios e permissões por perfil',
        footer: STACK,
      },
      3.4,
    );
    const scene = (name, start, fn) => recordScene(browser, 'wide', name, { start }, fn);
    const parts = [
      intro,
      await scene('l-painel', '/painel', (p, d) => sceneDashboard(p, d, { wide: true })),
      await scene('l-caixa', '/pdv', (p, d) => scenePos(p, d, { wide: true })),
      await scene('l-escada', '/produtos', sceneStaircase),
      await scene('l-entrada', '/entradas/nova', scenePurchase),
      await scene('l-abc', '/relatorios?aba=abc', sceneAbc),
      await scene('l-permissoes', '/perfis', (p, d) => scenePermissions(p, d, { wide: true })),
      await scene('l-auditoria', '/auditoria', sceneAudit),
    ];
    await restoreSellerSales(browser);
    parts.push(
      await recordCard(
        browser,
        'wide',
        'l-fim',
        {
          title: 'Código aberto no GitHub',
          subtitle: 'Testes, CI, ADRs e Docker: roda com um comando',
          link: LINK,
          footer: STACK,
        },
        4,
      ),
    );
    const dir = join(OUT, 'linkedin');
    await mkdir(dir, { recursive: true });
    assemble(parts, join(dir, 'balcao-linkedin.mp4'), { width: 1920, height: 1080 });
    cover(intro, join(dir, 'capa.png'));
  } finally {
    await restoreSellerSales(browser).catch(() => undefined);
    await browser.close();
  }
}

// ──────────────────────────────── Execução ────────────────────────────────────
const health = await fetch(`${BASE}/api/health`).catch(() => null);
if (!health?.ok) {
  console.error(
    `A API não respondeu em ${BASE}/api/health. Rode "npm run dev" (e "npm run db:demo").`,
  );
  process.exit(1);
}
await rm(RAW, { recursive: true, force: true });
await mkdir(RAW, { recursive: true });

const only = process.env.SOCIAL_ONLY;
if (!only || only === 'instagram') await instagram();
if (!only || only === 'linkedin') await linkedin();
if (!process.env.DEMO_DEBUG) await rm(RAW, { recursive: true, force: true });
