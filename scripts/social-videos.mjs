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
 * SOCIAL_MUSIC=<arquivo> gera também reel-balcao-musica.mp4: as transições caem nos
 * pulsos fortes da música e os cliques e teclas das cenas soam sincronizados por baixo.
 */
/* global window, addEventListener */
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playCard } from './lib/cards.mjs';
import {
  assemble,
  attachDebugLogging,
  cover,
  createDirector,
  FADE,
  ffmpeg,
  flashSyncMark,
  launchBrowser,
  layout,
  naturalLength,
  recordingContext,
  signIn,
  syncFrame,
  trimAfterSync,
  wait,
} from './lib/recorder.mjs';
import { beatGrid, gainForLoudness, renderSoundtrack, writeWav } from './lib/sound.mjs';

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

/**
 * Grava uma cena do app. Devolve o arquivo, quanto cortar do início (página carregando e
 * marcador de sincronia) e os cliques e teclas com o horário da página, para a trilha.
 */
async function recordScene(browser, format, name, { start, as = ADMIN }, scene) {
  const fmt = FORMATS[format];
  const context = await recordingContext(browser, { ...fmt, dir: RAW });
  await signIn(context, BASE, as);
  const events = [];
  await context.exposeBinding('__sfx', (_source, event) => events.push(event));
  await context.addInitScript(() => {
    const log = (event) => window.__sfx?.({ ...event, t: Date.now() });
    addEventListener('pointerdown', () => log({ type: 'click' }), true);
    addEventListener('keydown', (e) => log({ type: 'key', key: e.key }), true);
  });
  const page = await context.newPage();
  attachDebugLogging(page, BASE);
  await page.goto(`${BASE}${start}`);
  await page.waitForLoadState('networkidle');
  await wait(300);
  const syncT = await flashSyncMark(page);
  await wait(200);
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
  const syncAt = syncFrame(file, RAW);
  return {
    file,
    trim: trimAfterSync(syncAt),
    kind: 'scene',
    syncT,
    syncAt,
    events: events.filter((e) => e.t > syncT),
  };
}

async function recordCard(browser, format, name, card, seconds) {
  const context = await recordingContext(browser, { ...FORMATS[format], dir: RAW });
  const path = await playCard(context, { ...card, format }, seconds);
  await context.close();
  const file = join(RAW, `${String(++counter).padStart(2, '0')}-${name}.webm`);
  await rename(path, file);
  return { file, trim: 0.15, kind: 'card' };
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

/**
 * Cada gravação do caixa vende os mesmos produtos; sem reposição, o estoque acaba e a
 * API recusa a venda (409). Antes de gravar, dá entrada por ajuste no que estiver baixo,
 * como o gerente faria na tela de estoque.
 */
async function ensureStock(browser, searches, min = 30) {
  const context = await browser.newContext();
  await signIn(context, BASE, ADMIN);
  for (const search of searches) {
    const res = await context.request.get(
      `${BASE}/api/products?search=${encodeURIComponent(search)}&pageSize=1`,
    );
    const product = (await res.json()).data[0];
    if (!product || product.stockQty >= min) continue;
    const added = await context.request.post(`${BASE}/api/stock/adjustments`, {
      data: {
        productId: product.id,
        type: 'ADJUSTMENT_IN',
        quantity: min * 2 - product.stockQty,
        unitCostCents: product.costCents,
        note: 'Reposição para gravar os vídeos de demonstração',
      },
    });
    if (!added.ok()) throw new Error(`Não consegui repor ${product.name}: ${added.status()}`);
    console.log(`  estoque reposto: ${product.name} (${product.stockQty} → ${min * 2})`);
  }
  await context.close();
}

/** Produtos que a cena do caixa vende. */
const POS_PRODUCTS = ['arroz branco', 'refrigerante cola', 'feijão carioca'];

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

// ─────────────────────────── Reel no ritmo da música ──────────────────────────
/** Música do Reel (arquivo de áudio, ou vídeo com a música): ativa a versão com som. */
const MUSIC = process.env.SOCIAL_MUSIC;
/** Cliques e teclas ficam por baixo da música. */
const SFX_DB = -7;
/**
 * Quanto cada parte pode encurtar (no fim) ou congelar o último quadro para cair na
 * batida. As cenas terminam com 2,2–2,6 s parados numa legenda, então perdem até 0,8 s
 * sem cortar ação.
 */
const STRETCH = { card: { cut: 0.5, hold: 1 }, scene: { cut: 0.8, hold: 1 } };
/** O cartão final fica pelo menos isso na tela antes de a música acabar. */
const OUTRO_MIN = 2.3;

/**
 * Ajusta a duração das partes para o meio de cada transição cair num pulso forte da
 * música. Planeja de trás para frente: o cartão final entra no último pulso que ainda
 * deixa OUTRO_MIN segundos de música, e a diferença em relação ao tempo natural é
 * distribuída ao longo do vídeo antes de cada transição encaixar na batida mais perto.
 */
function alignToBeats(parts, grid) {
  const natural = parts.map(naturalLength);
  const n = parts.length;
  // Meio de cada transição no tempo natural.
  const mids = [];
  let start = 0;
  for (let i = 0; i < n - 1; i++) {
    mids.push(start + natural[i] - FADE / 2);
    start += natural[i] - FADE;
  }
  const lastMid = mids.at(-1);
  const goal = grid.pulses.filter((b) => b <= grid.duration - OUTRO_MIN + FADE / 2).at(-1);
  const shift = goal - lastMid;

  const timed = parts.map((p) => ({ ...p }));
  const report = [];
  start = 0;
  for (let i = 0; i < n - 1; i++) {
    const { cut, hold } = STRETCH[parts[i].kind];
    const want = i === n - 2 ? goal : mids[i] + shift * (mids[i] / lastMid);
    const lo = start + natural[i] - cut - FADE / 2;
    const hi = start + natural[i] + hold - FADE / 2;
    const options = grid.pulses.filter((b) => b >= lo && b <= hi);
    const beat = options.length
      ? options.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a))
      : Math.min(Math.max(want, lo), hi);
    if (!options.length) console.warn(`  transição ${i + 1} fora da batida (${want.toFixed(2)}s)`);
    timed[i].length = beat + FADE / 2 - start;
    report.push(`${beat.toFixed(2)}s (${(timed[i].length - natural[i]).toFixed(2)})`);
    start = beat - FADE / 2;
  }
  timed[n - 1].length = Math.max(1.5, grid.duration - start);
  console.log(`  transições (ajuste de cada parte): ${report.join(', ')}`);
  console.log(
    `  cartão final: ${timed[n - 1].length.toFixed(2)} s; total ${grid.duration.toFixed(2)} s`,
  );
  return timed;
}

/** Música + cliques e teclas das cenas, no tempo final. */
function reelSoundtrack(parts) {
  const { starts, total } = layout(parts);
  const cues = [];
  parts.forEach((part, i) => {
    for (const e of part.events ?? []) {
      const local = (e.t - part.syncT) / 1000 + part.syncAt - part.trim;
      if (local < 0 || local > part.length - FADE / 2) continue;
      const t = starts[i] + local;
      if (e.type === 'click') cues.push({ type: 'click', t });
      if (e.type === 'key') {
        const key = e.key === 'Enter' ? 'enter' : e.key === ' ' ? 'space' : 'char';
        cues.push({ type: 'key', key, t });
      }
    }
  });
  const sfx = join(RAW, 'cliques.wav');
  writeWav(sfx, renderSoundtrack({ duration: total, cues }));
  const mix = join(RAW, 'reel-mix.wav');
  const ok = ffmpeg([
    '-i',
    MUSIC,
    '-i',
    sfx,
    '-filter_complex',
    `[0:a:0]atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS,aresample=48000,` +
      `aformat=channel_layouts=stereo,afade=t=out:st=${(total - 0.6).toFixed(3)}:d=0.6[m];` +
      `[1:a]volume=${SFX_DB}dB[s];[m][s]amix=inputs=2:normalize=0:duration=first[a]`,
    '-map',
    '[a]',
    mix,
  ]);
  if (!ok) throw new Error('ffmpeg falhou ao mixar a música');
  console.log(`  trilha: música + ${cues.length} cliques e teclas`);
  return { file: mix, gainDb: gainForLoudness(mix, -14) };
}

// ──────────────────────────────── Roteiros ────────────────────────────────────
async function instagram() {
  console.log('Instagram (1080×1920)…');
  const browser = await launchBrowser({ scale: FORMATS.vertical.scale });
  await ensureStock(browser, POS_PRODUCTS);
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
    const reel = [intro, ...clips.flatMap((c) => [c.title, c.body]), outro];
    assemble(reel, join(dir, 'reel-balcao.mp4'), size);
    if (MUSIC) {
      const timed = alignToBeats(reel, beatGrid(MUSIC));
      assemble(timed, join(dir, 'reel-balcao-musica.mp4'), {
        ...size,
        audio: reelSoundtrack(timed),
      });
    }
    cover(intro, join(dir, 'capa.png'));
  } finally {
    await restoreSellerSales(browser).catch(() => undefined);
    await browser.close();
  }
}

async function linkedin() {
  console.log('LinkedIn (1920×1080)…');
  const browser = await launchBrowser({ scale: FORMATS.wide.scale });
  await ensureStock(browser, POS_PRODUCTS);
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
