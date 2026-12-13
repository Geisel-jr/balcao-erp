/**
 * Grava um vídeo de demonstração do Balcão percorrendo todas as áreas do sistema.
 *
 *   npm run db:demo      recria os dados de demonstração (APAGA o banco de desenvolvimento)
 *   npm run dev          API e web rodando
 *   npm run demo:video   grava media/balcao-demo.webm e, com ffmpeg, media/balcao-demo.mp4
 *
 * Variáveis: BASE_URL (padrão http://localhost:5173), BROWSER_CHANNEL (msedge/chrome),
 * FFMPEG (caminho do executável), HEADLESS=1 (onde o modo sem janela funciona).
 * O Playwright grava só o conteúdo da página: as legendas e o cursor são desenhados nela.
 */
/* global window, document */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'media');
const RAW = join(OUT, 'raw');
const SIZE = { width: 1440, height: 900 };
const channel = process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');

// ───────────────────────── Camada de legenda e cursor ─────────────────────────
const OVERLAY = () => {
  const install = () => {
    if (document.getElementById('__demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #__demo-cursor{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;
        transform:translate(-100px,-100px);transition:transform 40ms linear}
      #__demo-cursor svg{filter:drop-shadow(0 2px 3px rgb(0 0 0/.35))}
      #__demo-ring{position:fixed;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;z-index:2147483646;
        pointer-events:none;border:3px solid #f5b800;opacity:0;transform:scale(.4)}
      #__demo-ring.on{animation:__ring .45s cubic-bezier(.16,1,.3,1)}
      @keyframes __ring{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(1.4)}}
      #__demo-caption{position:fixed;left:272px;bottom:28px;z-index:2147483645;pointer-events:none;display:flex;gap:14px;
        align-items:flex-start;max-width:760px;background:#15171c;color:#fff;padding:16px 22px 16px 18px;
        font-family:'Archivo Variable',system-ui,sans-serif;box-shadow:0 18px 40px -16px rgb(0 0 0/.55);
        opacity:0;transform:translateY(10px);transition:opacity .25s,transform .35s cubic-bezier(.16,1,.3,1)}
      #__demo-caption.on{opacity:1;transform:none}
      #__demo-caption i{flex:none;width:14px;height:14px;margin-top:7px;background:#f5b800}
      #__demo-caption b{display:block;font-size:24px;line-height:1.15;font-weight:700;font-stretch:78%;letter-spacing:-.01em}
      #__demo-caption span{display:block;margin-top:4px;font-size:15px;line-height:1.4;color:#c3cef2}`;
    document.head.appendChild(style);
    const cursor = document.createElement('div');
    cursor.id = '__demo-cursor';
    cursor.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#15171c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const ring = document.createElement('div');
    ring.id = '__demo-ring';
    const caption = document.createElement('div');
    caption.id = '__demo-caption';
    caption.innerHTML = '<i></i><div><b></b><span></span></div>';
    document.body.append(cursor, ring, caption);
    const last = window.__demoLast ?? { x: -100, y: -100 };
    cursor.style.transform = `translate(${last.x}px,${last.y}px)`;
    window.addEventListener(
      'mousemove',
      (e) => {
        window.__demoLast = { x: e.clientX, y: e.clientY };
        cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      },
      true,
    );
    window.addEventListener(
      'mousedown',
      (e) => {
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        ring.classList.remove('on');
        void ring.offsetWidth;
        ring.classList.add('on');
      },
      true,
    );
    window.__caption = (title, sub) => {
      if (!title) return caption.classList.remove('on');
      caption.querySelector('b').textContent = title;
      caption.querySelector('span').textContent = sub ?? '';
      caption.classList.add('on');
    };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
};

// ───────────────────────────────── Ajudantes ──────────────────────────────────
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let page;
let pointer = { x: SIZE.width / 2, y: SIZE.height / 2 };

async function caption(title, sub) {
  if (process.env.DEMO_DEBUG) {
    const stacks = await page.evaluate(() => window.__loopStacks?.splice(0) ?? []);
    for (const s of stacks) console.log(`pilha do laço:\n${s}`);
    if (stacks.length) {
      const sizes = await page.evaluate(() => (window.__roLog ?? []).slice(-24));
      console.log(`medições recentes do ResizeObserver:\n${sizes.join('\n')}`);
    }
    console.log(`cena: ${title}`);
  }
  if (process.env.DEMO_UNTIL && title.startsWith(process.env.DEMO_UNTIL))
    throw new Error('DEMO_UNTIL');
  await page.evaluate(([t, s]) => window.__caption?.(t, s), [title, sub]);
}

async function moveTo(x, y, steps = 28) {
  await page.mouse.move(x, y, { steps });
  pointer = { x, y };
}

async function point(locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Elemento sem posição: ${locator}`);
  await moveTo(box.x + box.width / 2, box.y + box.height / 2);
  return box;
}

async function click(locator, pauseAfter = 450) {
  await point(locator);
  await wait(180);
  await page.mouse.click(pointer.x, pointer.y);
  await wait(pauseAfter);
}

async function type(locator, text, delay = 70) {
  await click(locator, 150);
  await locator.pressSequentially(text, { delay });
}

async function scroll(dy, steps = 8) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy / steps);
    await wait(45);
  }
  await wait(350);
}

async function nav(label) {
  await click(
    page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: label }),
    900,
  );
}

async function login(role) {
  await click(page.getByRole('button', { name: new RegExp(role) }), 300);
  await click(page.getByRole('button', { name: 'Entrar', exact: true }), 1200);
}

async function logout() {
  await click(page.getByRole('button', { name: 'Sair' }), 1000);
}

async function sweep(locator, from = 0.05, to = 0.95, y = 0.55, steps = 60) {
  const box = await point(locator);
  await moveTo(box.x + box.width * from, box.y + box.height * y, 20);
  await moveTo(box.x + box.width * to, box.y + box.height * y, steps);
}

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

const browser = await chromium.launch({ channel, headless: Boolean(process.env.HEADLESS) });
const context = await browser.newContext({
  viewport: SIZE,
  recordVideo: { dir: RAW, size: SIZE },
  locale: 'pt-BR',
  timezoneId: 'America/Sao_Paulo',
  acceptDownloads: true,
});
await context.addInitScript(OVERLAY);
if (process.env.DEMO_DEBUG) {
  // Guarda a pilha de chamadas quando o React acusa laço de atualização.
  await context.addInitScript(() => {
    const original = console.error;
    console.error = (...args) => {
      if (String(args[0]).includes('Maximum update depth')) {
        window.__loopStacks = [...(window.__loopStacks ?? []), new Error().stack];
      }
      original(...args);
    };
    // Registra as medições entregues pelo ResizeObserver (elemento, largura × altura).
    const NativeRO = window.ResizeObserver;
    window.ResizeObserver = class extends NativeRO {
      constructor(callback) {
        super((entries, observer) => {
          for (const e of entries) {
            const el = e.target;
            const label = `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')}`;
            const log = (window.__roLog ??= []);
            log.push(
              `${performance.now().toFixed(0)}ms ${label} ${e.contentRect.width.toFixed(1)}×${e.contentRect.height.toFixed(1)}`,
            );
            if (log.length > 400) log.splice(0, 200);
          }
          callback(entries, observer);
        });
      }
    };
  });
}
page = await context.newPage();
if (process.env.DEMO_DEBUG) {
  page.on(
    'response',
    (r) => r.url().includes('/api/') && console.log('api', r.status(), r.url().replace(BASE, '')),
  );
  page.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
  page.on('pageerror', (e) => console.log('pageerror', e.message));
}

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

  const localLinks = join(
    process.env.LOCALAPPDATA ?? '',
    'Microsoft',
    'WinGet',
    'Links',
    'ffmpeg.exe',
  );
  const ffmpeg = process.env.FFMPEG ?? (existsSync(localLinks) ? localLinks : 'ffmpeg');
  const mp4 = join(OUT, 'balcao-demo.mp4');
  const result = spawnSync(
    ffmpeg,
    [
      '-y',
      '-loglevel',
      'error',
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
      '-movflags',
      '+faststart',
      '-an',
      mp4,
    ],
    { stdio: 'inherit' },
  );
  if (result.status === 0) console.log(`✓ ${mp4}`);
  else
    console.log(
      'ffmpeg não encontrado ou falhou: o vídeo ficou só em WebM. Defina FFMPEG com o caminho do executável.',
    );
}
