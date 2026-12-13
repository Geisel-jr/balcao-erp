/**
 * Vídeo "o código por trás do Balcão": trechos reais do projeto sendo digitados num
 * editor, seguidos da suíte de testes rodando no terminal. É uma reconstituição em
 * velocidade acelerada (indicada na barra de status).
 *
 *   npm run code:video     grava media/code/balcao-codigo.mp4 (horizontal) e
 *                          balcao-codigo-vertical.mp4 (Reels/Stories); requer ffmpeg
 *   CODE_ONLY=vertical     grava só um dos formatos
 *
 * A saída do terminal vem de media/test-output.txt. Para atualizá-la:
 *   cd apps/api && npx vitest run --reporter=verbose > ../../media/test-output.txt
 */
/* global window */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeToTokens } from 'shiki';
import { playCard } from './lib/cards.mjs';
import { editorHtml } from './lib/editor.mjs';
import {
  assemble,
  cover,
  findFfmpeg,
  launchBrowser,
  layout,
  recordingContext,
} from './lib/recorder.mjs';
import { gainForLoudness, renderSoundtrack, writeWav } from './lib/sound.mjs';

/** Loudness da trilha: um pouco abaixo dos -14 LUFS do Instagram, com folga para música. */
const TARGET_LUFS = -16;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'media', 'code');
const RAW = join(OUT, 'raw');
const THEME = 'github-dark-default';
const LINK = 'github.com/Geisel-jr/balcao-erp';
const STACK = 'TypeScript · Fastify · Prisma · PostgreSQL · React';
const MIGRATION = 'apps/api/prisma/migrations/20261213015633_init/migration.sql';

// ───────────────────────────── Trechos de código ──────────────────────────────
const fileLines = (path) =>
  readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n').split('\n');

/**
 * Recorta do arquivo real: da linha que casa `start` até a `endOccurrence`-ésima linha
 * seguinte que casa `end` (inclusive). Nada é reescrito.
 */
function snippet(path, start, end, { withDocComment = false, endOccurrence = 1 } = {}) {
  const lines = fileLines(path);
  let from = lines.findIndex((l) => start.test(l));
  if (from < 0) throw new Error(`Início não encontrado em ${path}: ${start}`);
  if (withDocComment) while (from > 0 && /^\s*(\/\*\*|\*)/.test(lines[from - 1])) from--;
  let to = from;
  for (let n = 0; n < endOccurrence; n++) {
    to = lines.findIndex((l, i) => i > to && end.test(l));
    if (to < 0) throw new Error(`Fim não encontrado em ${path}: ${end}`);
  }
  return lines.slice(from, to + 1).join('\n');
}

async function tokens(code, lang) {
  const { tokens: lines } = await codeToTokens(code, { lang, theme: THEME });
  return lines.map((line) =>
    line.map((t) => ({
      content: t.content,
      color: t.color ?? '#c9d1d9',
      italic: Boolean((t.fontStyle ?? 0) & 1),
    })),
  );
}

const BLANK = [[]];

const FILES = {
  schema: {
    path: 'apps/api/prisma/schema.prisma',
    name: 'schema.prisma',
    icon: '#2d9cdb',
    langLabel: 'Prisma',
  },
  migration: { path: MIGRATION, name: 'migration.sql', icon: '#e8a33d', langLabel: 'SQL' },
  ledger: {
    path: 'apps/api/src/modules/stock/ledger.ts',
    name: 'ledger.ts',
    icon: '#3178c6',
    langLabel: 'TypeScript',
  },
  test: {
    path: 'apps/api/test/sales.test.ts',
    name: 'sales.test.ts',
    icon: '#3178c6',
    langLabel: 'TypeScript',
  },
};

const TREE = [
  { label: 'apps', depth: 0, dir: true },
  { label: 'api', depth: 1, dir: true },
  { label: 'prisma', depth: 2, dir: true },
  { label: 'migrations', depth: 3, dir: true },
  { label: '20261213015633_init', depth: 4, dir: true },
  { label: 'migration.sql', depth: 5, path: MIGRATION, icon: '#e8a33d' },
  { label: 'schema.prisma', depth: 3, path: FILES.schema.path, icon: '#2d9cdb' },
  { label: 'seed.ts', depth: 3, icon: '#3178c6' },
  { label: 'src', depth: 2, dir: true },
  { label: 'modules', depth: 3, dir: true },
  { label: 'sales', depth: 4, dir: true },
  { label: 'stock', depth: 4, dir: true },
  { label: 'cost.ts', depth: 5, icon: '#3178c6' },
  { label: 'ledger.ts', depth: 5, path: FILES.ledger.path, icon: '#3178c6' },
  { label: 'routes.ts', depth: 5, icon: '#3178c6' },
  { label: 'test', depth: 2, dir: true },
  { label: 'sales.test.ts', depth: 3, path: FILES.test.path, icon: '#3178c6' },
  { label: 'web', depth: 1, dir: true },
  { label: 'docs', depth: 0, dir: true },
  { label: 'docker-compose.yml', depth: 0, icon: '#e8a33d' },
  { label: 'README.md', depth: 0, icon: '#626877' },
];

function terminalOutput() {
  const file = join(ROOT, 'media', 'test-output.txt');
  if (!existsSync(file)) {
    throw new Error('Falta media/test-output.txt. Veja o comentário no topo deste arquivo.');
  }
  const lines = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
  return [
    { text: '', kind: 'dim', delay: 120 },
    { text: '> @balcao/api@1.0.0 test', kind: 'dim', delay: 60 },
    { text: '> vitest run --reporter=verbose', kind: 'dim', delay: 900 },
    ...lines
      .filter((l) => l.trim())
      .map((l) => {
        if (l.includes('✓')) return { text: l, kind: 'ok', delay: 24 };
        if (/Test Files|Tests\s/.test(l)) return { text: l, kind: 'pass', delay: 300 };
        if (l.includes('RUN')) return { text: l, kind: 'dim', delay: 700 };
        return { text: l, kind: 'dim', delay: 120 };
      }),
  ];
}

async function timeline() {
  const schema = await tokens(
    snippet(FILES.schema.path, /^model StockMovement \{/, /^\}/),
    'prisma',
  );
  const checks = await tokens(snippet(MIGRATION, /^ALTER TABLE "products"$/, /^ {2}\);$/), 'sql');
  const trigger = await tokens(
    snippet(MIGRATION, /^-- O livro-razão de estoque é somente-inserção/, /EXECUTE FUNCTION/),
    'sql',
  );
  const lock = await tokens(
    snippet(FILES.ledger.path, /^export async function lockProducts/, /^\}/, {
      withDocComment: true,
    }),
    'typescript',
  );
  const apply = await tokens(
    snippet(FILES.ledger.path, /^export async function applyMovement/, /^ {2}\}$/, {
      endOccurrence: 2,
    }),
    'typescript',
  );
  const test = await tokens(
    snippet(FILES.test.path, /it\('duas vendas simultâneas/, /^ {2}\}\);$/),
    'typescript',
  );

  return [
    { type: 'open', ...FILES.schema },
    {
      type: 'caption',
      caption: {
        title: 'O livro-razão do estoque',
        sub: 'Cada movimento guarda quantidade, custo e o saldo resultante',
      },
    },
    { type: 'pause', ms: 700 },
    { type: 'type', lines: schema },
    { type: 'pause', ms: 1800 },

    { type: 'open', ...FILES.migration },
    {
      type: 'caption',
      caption: {
        title: 'Regras dentro do banco',
        sub: 'CHECKs: estoque nunca negativo, sinal coerente com o tipo',
      },
    },
    { type: 'pause', ms: 700 },
    { type: 'type', lines: [...checks, ...BLANK] },
    {
      type: 'caption',
      caption: {
        title: 'Histórico que não se apaga',
        sub: 'Um gatilho recusa UPDATE e DELETE no livro-razão',
      },
    },
    { type: 'type', lines: trigger },
    { type: 'pause', ms: 1800 },

    { type: 'open', ...FILES.ledger },
    {
      type: 'caption',
      caption: {
        title: 'Trava de linha contra corrida',
        sub: 'SELECT … FOR UPDATE, sempre na mesma ordem: sem deadlock',
      },
    },
    { type: 'pause', ms: 700 },
    { type: 'type', lines: [...lock, ...BLANK] },
    {
      type: 'caption',
      caption: {
        title: 'Uma única porta para mudar saldo',
        sub: 'Trava, confere o saldo e só então grava o movimento',
      },
    },
    { type: 'type', lines: apply },
    { type: 'pause', ms: 1800 },

    { type: 'open', ...FILES.test },
    {
      type: 'caption',
      caption: {
        title: 'O teste da última unidade',
        sub: 'Duas vendas ao mesmo tempo: exatamente uma passa',
      },
    },
    { type: 'pause', ms: 700 },
    { type: 'type', lines: test },
    { type: 'pause', ms: 1500 },

    {
      type: 'caption',
      caption: {
        title: '125 testes contra PostgreSQL real',
        sub: 'Regras de estoque, vendas, permissões e relatórios',
      },
    },
    {
      type: 'terminal',
      command: 'npm test -w apps/api -- --reporter=verbose',
      output: terminalOutput(),
    },
    { type: 'pause', ms: 3800 },
  ];
}

// ──────────────────────────────── Gravação ────────────────────────────────────
/**
 * horizontal: 1920×1080 para LinkedIn e YouTube. vertical: 1080×1920 para Reels e
 * Stories, com digitação um pouco mais rápida para caber no ritmo do Instagram.
 */
const FORMATS = {
  horizontal: {
    viewport: { width: 1280, height: 720 },
    scale: 1.5,
    layout: 'wide',
    card: 'wide',
    speed: 1,
    speedLabel: '▶ 4×',
    out: 'balcao-codigo.mp4',
    cover: 'capa.png',
  },
  vertical: {
    viewport: { width: 540, height: 960 },
    scale: 2,
    layout: 'vertical',
    card: 'vertical',
    speed: 1.5,
    speedLabel: '▶ 6×',
    out: 'balcao-codigo-vertical.mp4',
    cover: 'capa-vertical.png',
  },
};
let counter = 0;

async function save(video, name) {
  const file = join(RAW, `${String(++counter).padStart(2, '0')}-${name}.webm`);
  await rename(await video, file);
  return file;
}

async function recordCard(browser, format, name, card, seconds) {
  const context = await recordingContext(browser, { ...format, dir: RAW });
  const path = playCard(context, { ...card, format: format.card }, seconds);
  const file = await save(path, name);
  await context.close();
  return { file, trim: 0.15 };
}

async function recordEditor(browser, format, steps) {
  const context = await recordingContext(browser, { ...format, dir: RAW });
  const page = await context.newPage();
  page.on('pageerror', (err) => console.error(`Erro na página do editor: ${err.message}`));
  await page.setContent(
    editorHtml({
      tree: TREE,
      timeline: steps,
      speedLabel: format.speedLabel,
      branch: 'main',
      layout: format.layout,
      speed: format.speed,
    }),
  );
  await page.waitForFunction(() => window.__done === true, null, {
    timeout: 8 * 60_000,
    polling: 250,
  });
  await page.waitForTimeout(200);
  const events = await page.evaluate(() => window.__events);
  const video = page.video();
  await context.close();
  const file = await save(video.path(), 'editor');
  const syncAt = syncFrame(file);
  // Corta o marcador: o trecho começa 4 quadros (25 fps) depois da virada. O corte cai
  // exatamente sobre um quadro; fora da grade, o assemble adiantaria a imagem em até 40 ms.
  return { file, trim: Math.round((syncAt + 0.16) * 25) / 25, events, syncAt };
}

/**
 * Instante (s), no vídeo bruto, em que o marcador amarelo do editor some (evento
 * "sync"): a âncora entre o relógio da página e o tempo do vídeo.
 */
function syncFrame(file) {
  // Caminho relativo (cwd = RAW): o filtro não aceita "C:" sem escapes.
  spawnSync(
    findFfmpeg(),
    [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      '-vf',
      'scale=64:-1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=stats.txt',
      '-f',
      'null',
      '-',
    ],
    { cwd: RAW },
  );
  const frames = [];
  for (const line of readFileSync(join(RAW, 'stats.txt'), 'utf8').split('\n')) {
    const pts = /pts_time:([\d.]+)/.exec(line);
    if (pts) frames.push({ t: Number(pts[1]) });
    const yavg = /YAVG=([\d.]+)/.exec(line);
    if (yavg && frames.length) frames.at(-1).y = Number(yavg[1]);
  }
  // Amarelo #f5b800 tem luma ~180; a página em branco ~255 e o editor ~20.
  const yellow = frames.findIndex((f) => f.y > 150 && f.y < 215);
  const after = frames.findIndex((f, i) => i > yellow && f.y < 100);
  if (yellow < 0 || after < 0) throw new Error(`Marcador de sincronia não encontrado em ${file}`);
  return frames[after].t;
}

/** Converte os eventos do editor e dos cartões em deixas da trilha, no tempo final. */
function soundCues(parts) {
  const [, editor] = parts;
  const { starts, total } = layout(parts);
  const anchor = editor.events.find((e) => e.type === 'sync').t;
  const at = (event) => starts[1] + (event.t - anchor) / 1000 + editor.syncAt - editor.trim;
  const cues = [{ type: 'intro', t: 0.05 }];
  let lastOpen = -Infinity;
  for (const event of editor.events) {
    const t = at(event);
    if (event.type === 'key') cues.push({ type: 'key', key: event.key, t });
    if (event.type === 'open' || event.type === 'termopen') {
      cues.push({ type: event.type, t });
      lastOpen = t;
    }
    // Legenda que muda junto com a troca de arquivo já tem o sopro da transição.
    if (event.type === 'caption' && t - lastOpen > 0.5) cues.push({ type: 'caption', t });
    if (event.type === 'line' && event.kind === 'ok') cues.push({ type: 'tick', t });
    if (event.type === 'line' && /Tests\s+\d+ passed/.test(event.text)) {
      cues.push({ type: 'success', t });
    }
  }
  cues.push({ type: 'outro', t: starts[2] });
  return { cues, total };
}

async function recordFormat(key, steps) {
  const format = FORMATS[key];
  const { width, height } = format.viewport;
  console.log(`Gravando a versão ${key}…`);
  const browser = await launchBrowser({ scale: format.scale });
  try {
    const intro = await recordCard(
      browser,
      format,
      'intro',
      {
        title: 'O código por trás do Balcão',
        subtitle: 'Modelagem séria, regras dentro do banco e testes de concorrência',
        footer: STACK,
      },
      3.4,
    );
    const editor = await recordEditor(browser, format, steps);
    const outro = await recordCard(
      browser,
      format,
      'fim',
      {
        title: 'Código aberto no GitHub',
        subtitle: 'Leia, rode com um comando e veja os testes passarem',
        link: LINK,
        footer: STACK,
      },
      4,
    );
    await mkdir(OUT, { recursive: true });
    const parts = [intro, editor, outro];
    const { cues, total } = soundCues(parts);
    const wav = join(RAW, `trilha-${key}.wav`);
    writeWav(wav, renderSoundtrack({ duration: total, cues }));
    const gainDb = gainForLoudness(wav, TARGET_LUFS);
    console.log(
      `Trilha: ${cues.filter((c) => c.type === 'key').length} teclas registradas, ` +
        `marcador some em ${editor.syncAt.toFixed(2)} s do bruto, ganho ${gainDb.toFixed(1)} dB`,
    );
    assemble(parts, join(OUT, format.out), {
      width: width * format.scale,
      height: height * format.scale,
      audio: { file: wav, gainDb },
    });
    cover(intro, join(OUT, format.cover));
  } finally {
    await browser.close();
  }
}

// Novas tentativas: o antivírus do Windows às vezes segura um .webm recém-gravado.
const CLEAN = { recursive: true, force: true, maxRetries: 10, retryDelay: 300 };
await rm(RAW, CLEAN);
await mkdir(RAW, { recursive: true });

const steps = await timeline();
const chars = steps
  .filter((s) => s.type === 'type')
  .flatMap((s) => s.lines.flat())
  .reduce((n, t) => n + t.content.replace(/ {2,}/g, ' ').length, 0);
console.log(`Digitando ${chars} caracteres de código real…`);

// CODE_ONLY=vertical (ou horizontal) grava só um formato.
const only = process.env.CODE_ONLY;
const keys = only ? only.split(',') : Object.keys(FORMATS);
const unknown = keys.filter((k) => !FORMATS[k]);
if (unknown.length) throw new Error(`Formato desconhecido: ${unknown.join(', ')}`);
try {
  for (const key of keys) await recordFormat(key, steps);
} finally {
  await rm(RAW, CLEAN).catch((err) => console.warn(`Não consegui limpar ${RAW}: ${err.message}`));
}
