/**
 * Base compartilhada dos roteiros de vídeo (demo-video.mjs e social-videos.mjs).
 *
 * O Playwright grava só o conteúdo da página. Por isso a legenda e o cursor são
 * desenhados na própria página por OVERLAY, e os ajudantes de createDirector movem
 * o mouse em passos visíveis antes de clicar.
 */
/* global window, document */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const BROWSER_CHANNEL =
  process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');

/** Estilos da legenda por formato. "vertical" fica acima da área que o Instagram cobre. */
export const CAPTION_LAYOUTS = {
  desktop: {
    left: '272px',
    right: 'auto',
    bottom: '28px',
    maxWidth: '760px',
    title: 24,
    sub: 15,
    square: 14,
  },
  wide: {
    left: '284px',
    right: 'auto',
    bottom: '40px',
    maxWidth: '980px',
    title: 34,
    sub: 20,
    square: 18,
  },
  vertical: {
    left: '16px',
    right: '16px',
    bottom: '170px',
    maxWidth: 'none',
    title: 30,
    sub: 17,
    square: 16,
  },
};

// ───────────────────────── Camada de legenda e cursor ─────────────────────────
export const OVERLAY = (layout) => {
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
      #__demo-caption{position:fixed;left:${layout.left};right:${layout.right};bottom:${layout.bottom};
        z-index:2147483645;pointer-events:none;display:flex;gap:14px;align-items:flex-start;max-width:${layout.maxWidth};
        background:#15171c;color:#fff;padding:16px 22px 16px 18px;font-family:'Archivo Variable',system-ui,sans-serif;
        box-shadow:0 18px 40px -16px rgb(0 0 0/.55);opacity:0;transform:translateY(10px);
        transition:opacity .25s,transform .35s cubic-bezier(.16,1,.3,1)}
      #__demo-caption.on{opacity:1;transform:none}
      #__demo-caption i{flex:none;width:${layout.square}px;height:${layout.square}px;margin-top:${layout.title * 0.3}px;
        background:#f5b800}
      #__demo-caption b{display:block;font-size:${layout.title}px;line-height:1.12;font-weight:700;font-stretch:78%;
        letter-spacing:-.01em}
      #__demo-caption span{display:block;margin-top:4px;font-size:${layout.sub}px;line-height:1.4;color:#c3cef2}
      #__demo-caption span:empty{display:none}`;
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

/** Diagnóstico (DEMO_DEBUG): pilha de laços do React e medições do ResizeObserver. */
export const DEBUG_HOOKS = () => {
  const original = console.error;
  console.error = (...args) => {
    if (String(args[0]).includes('Maximum update depth')) {
      window.__loopStacks = [...(window.__loopStacks ?? []), new Error().stack];
    }
    original(...args);
  };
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
};

// ─────────────────────────────── Navegador ────────────────────────────────────
/**
 * `scale` é a densidade de pixels da gravação. O vídeo do Playwright sai na resolução
 * lógica da página; para gravar em 2× de verdade, o próprio navegador precisa
 * renderizar em 2× (--force-device-scale-factor), então cada escala usa um navegador.
 */
export function launchBrowser({ scale = 1 } = {}) {
  return chromium.launch({
    channel: BROWSER_CHANNEL,
    headless: Boolean(process.env.HEADLESS),
    args: scale === 1 ? [] : [`--force-device-scale-factor=${scale}`],
  });
}

/**
 * Contexto que grava vídeo com viewport × scale pixels. Use um navegador aberto com a
 * mesma `scale` (launchBrowser).
 */
export async function recordingContext(
  browser,
  { viewport, scale = 1, mobile = false, dir, layout },
) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: scale,
    isMobile: mobile,
    hasTouch: mobile,
    recordVideo: { dir, size: { width: viewport.width * scale, height: viewport.height * scale } },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    acceptDownloads: true,
  });
  await context.addInitScript(OVERLAY, CAPTION_LAYOUTS[layout]);
  if (process.env.DEMO_DEBUG) await context.addInitScript(DEBUG_HOOKS);
  return context;
}

export function attachDebugLogging(page, base) {
  if (!process.env.DEMO_DEBUG) return;
  page.on(
    'response',
    (r) => r.url().includes('/api/') && console.log('api', r.status(), r.url().replace(base, '')),
  );
  page.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
  page.on('pageerror', (e) => console.log('pageerror', e.message));
}

/** Entra pela API (sem passar pela tela de login): o cookie fica no contexto. */
export async function signIn(context, base, email) {
  const res = await context.request.post(`${base}/api/auth/login`, {
    data: { email, password: 'balcao123' },
  });
  if (!res.ok()) throw new Error(`Login de ${email} falhou: ${res.status()}`);
}

// ──────────────────────────────── Direção ─────────────────────────────────────
// ───────────────────────────── Sincronia de som ───────────────────────────────
/**
 * Marcador de sincronia: a tela fica amarela por um instante e some num horário
 * registrado pela página. syncFrame acha essa virada no vídeo bruto, o que amarra o
 * relógio da página ao tempo do vídeo; o trecho é cortado logo depois, fora do vídeo.
 */
export async function flashSyncMark(page, ms = 400) {
  await page.evaluate(() => {
    const mark = document.createElement('div');
    mark.id = '__sync-mark';
    mark.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#f5b800';
    document.body.appendChild(mark);
  });
  await wait(ms);
  return page.evaluate(() => {
    document.getElementById('__sync-mark')?.remove();
    return Date.now();
  });
}

/**
 * Instante (s), no vídeo bruto, em que o marcador amarelo some. Reconhece o amarelo
 * pela cor (U baixo), então funciona sobre telas claras ou escuras.
 */
export function syncFrame(file, workDir) {
  // Caminho relativo (cwd = workDir): o filtro não aceita "C:" sem escapes.
  spawnSync(
    findFfmpeg(),
    [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      '-vf',
      'scale=64:-1,signalstats,metadata=print:key=lavfi.signalstats.UAVG:file=sync-stats.txt',
      '-f',
      'null',
      '-',
    ],
    { cwd: workDir },
  );
  const frames = [];
  for (const line of readFileSync(join(workDir, 'sync-stats.txt'), 'utf8').split('\n')) {
    const pts = /pts_time:([\d.]+)/.exec(line);
    if (pts) frames.push({ t: Number(pts[1]) });
    const u = /UAVG=([\d.]+)/.exec(line);
    if (u && frames.length) frames.at(-1).u = Number(u[1]);
  }
  // Amarelo #f5b800 tem U ~26; telas do app e o editor ficam perto de 128 ou acima.
  const yellow = frames.findIndex((f) => f.u < 60);
  const after = frames.findIndex((f, i) => i > yellow && f.u > 90);
  if (yellow < 0 || after < 0) throw new Error(`Marcador de sincronia não encontrado em ${file}`);
  return frames[after].t;
}

/** Corte logo depois do marcador, sobre a grade de 25 quadros/s do vídeo bruto. */
export const trimAfterSync = (syncAt) => Math.round((syncAt + 0.16) * 25) / 25;

export function createDirector(page, { mobile = false } = {}) {
  const size = page.viewportSize();
  let pointer = { x: size.width / 2, y: size.height / 2 };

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
    if (process.env.DEMO_UNTIL && title?.startsWith(process.env.DEMO_UNTIL))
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
    if (mobile) await click(page.getByRole('button', { name: 'Abrir menu' }), 500);
    const scope = mobile ? page.getByRole('dialog', { name: 'Menu' }) : page;
    await click(
      scope.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: label }),
      900,
    );
  }

  async function login(role) {
    // Logo depois de sair, a tela de login ainda pode estar montando: um clique cedo
    // demais preenche um formulário que é descartado. Espera e confere o preenchimento.
    await page.getByRole('heading', { name: 'Contas de demonstração' }).waitFor();
    // Um aviso da tela anterior (ex.: "Permissões salvas") pode cobrir os botões de conta.
    await page
      .waitForFunction(() => !document.querySelector('[data-sonner-toast]'), null, {
        timeout: 8000,
      })
      .catch(() => undefined);
    await wait(400);
    const email = page.getByLabel('E-mail');
    for (let attempt = 0; attempt < 3 && !(await email.inputValue()); attempt++) {
      await click(page.getByRole('button', { name: new RegExp(role) }), 400);
    }
    if (!(await email.inputValue())) throw new Error(`Não consegui preencher o login de ${role}`);
    await click(page.getByRole('button', { name: 'Entrar', exact: true }), 1200);
  }

  async function logout() {
    if (mobile) await click(page.getByRole('button', { name: 'Abrir menu' }), 500);
    await click(page.getByRole('button', { name: 'Sair' }).first(), 1000);
  }

  async function sweep(locator, from = 0.05, to = 0.95, y = 0.55, steps = 60) {
    const box = await point(locator);
    await moveTo(box.x + box.width * from, box.y + box.height * y, 20);
    await moveTo(box.x + box.width * to, box.y + box.height * y, steps);
  }

  return { caption, moveTo, point, click, type, scroll, nav, login, logout, sweep, wait };
}

// ───────────────────────────────── ffmpeg ─────────────────────────────────────
export function findFfmpeg(tool = 'ffmpeg') {
  if (tool === 'ffmpeg' && process.env.FFMPEG) return process.env.FFMPEG;
  const links = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Links', `${tool}.exe`);
  return existsSync(links) ? links : tool;
}

export function ffmpeg(args, { quiet = true } = {}) {
  const result = spawnSync(
    findFfmpeg(),
    ['-y', ...(quiet ? ['-loglevel', 'error'] : []), ...args],
    {
      stdio: 'inherit',
    },
  );
  return result.status === 0;
}

export function probeDuration(file) {
  const out = spawnSync(
    findFfmpeg('ffprobe'),
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  );
  return Number(out.stdout.trim());
}

// ─────────────────────────────── Montagem ─────────────────────────────────────
export const FADE = 0.35;

/**
 * Masterização da trilha: corta acima de 15 kHz (cliques secos fazem o AAC estourar o
 * pico em ~3 dB) e limita em -2 dBFS.
 */
export const MASTER_CHAIN = 'lowpass=f=15000:p=2,alimiter=limit=0.79:level=false';

/** Duração útil do trecho bruto depois do corte inicial. */
export function naturalLength(part) {
  return Math.max(0.5, probeDuration(part.file) - part.trim);
}

/**
 * Onde cada trecho começa no vídeo montado (as transições sobrepõem FADE segundos).
 * Um instante `t` do arquivo bruto do trecho i fica em `starts[i] + t - parts[i].trim`.
 */
export function layout(parts) {
  const durations = parts.map((p) => p.length ?? naturalLength(p));
  const starts = [];
  let total = 0;
  durations.forEach((d, i) => {
    starts.push(i === 0 ? 0 : total - FADE);
    total = i === 0 ? d : total + d - FADE;
  });
  return { durations, starts, total };
}

/**
 * Emenda os trechos com transições e grava MP4 H.264. Sem `audio`, a faixa de áudio é
 * silenciosa; com `audio: { file, gainDb }`, usa a trilha (com limitador de pico).
 */
export function assemble(parts, out, { width, height, audio } = {}) {
  const inputs = [];
  const filters = [];
  let total = 0;
  const { durations } = layout(parts);
  parts.forEach((p, i) => {
    inputs.push('-ss', p.trim.toFixed(2), '-i', p.file);
    filters.push(
      `[${i}:v]fps=30,scale=${width}:${height}:flags=lanczos,setsar=1,format=yuv420p,setpts=PTS-STARTPTS` +
        // `length` encurta o trecho ou congela o último quadro até a duração pedida.
        (p.length
          ? `,tpad=stop_mode=clone:stop_duration=${(p.length + 1).toFixed(2)},trim=duration=${p.length.toFixed(3)},setpts=PTS-STARTPTS`
          : '') +
        `[v${i}]`,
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
  if (audio) {
    inputs.push('-i', audio.file);
    filters.push(
      `[${parts.length}:a]volume=${(audio.gainDb ?? 0).toFixed(2)}dB,${MASTER_CHAIN},` +
        `apad,atrim=0:${total.toFixed(3)}[aout]`,
    );
  } else {
    inputs.push(
      '-f',
      'lavfi',
      '-t',
      total.toFixed(2),
      '-i',
      'anullsrc=channel_layout=stereo:sample_rate=48000',
    );
  }
  const ok = ffmpeg([
    ...inputs,
    '-filter_complex',
    filters.join(';'),
    '-map',
    `[${last}]`,
    '-map',
    audio ? '[aout]' : `${parts.length}:a`,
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
    audio ? '192k' : '128k',
    '-shortest',
    '-movflags',
    '+faststart',
    out,
  ]);
  if (!ok) throw new Error(`ffmpeg falhou ao montar ${out}`);
  console.log(`✓ ${out} (${total.toFixed(1)} s)`);
}

export function cover(cardPart, out) {
  ffmpeg(['-sseof', '-0.2', '-i', cardPart.file, '-frames:v', '1', out]);
  console.log(`✓ ${out}`);
}
