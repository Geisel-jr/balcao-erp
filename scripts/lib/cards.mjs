/**
 * Cartões de abertura e encerramento dos vídeos, na identidade do Balcão.
 * Cada cartão é uma página HTML animada, gravada pelo Playwright como qualquer cena.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { wait } from './recorder.mjs';

const FONT = readFileSync(
  fileURLToPath(
    new URL(
      '../../node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2',
      import.meta.url,
    ),
  ),
).toString('base64');

const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Degraus da escada (alturas relativas), o mesmo desenho da tela de login. */
const STEPS = [3, 5, 4, 7, 6, 9, 8, 11, 10, 13];

function staircase() {
  const bars = STEPS.map(
    (h, i) =>
      `<rect class="bar" style="animation-delay:${0.15 + i * 0.06}s" x="${i * 40}" y="${300 - h * 20}" width="38" height="${h * 20}" fill="rgb(255 255 255 / ${i % 2 ? 0.14 : 0.22})"/>`,
  ).join('');
  const line = STEPS.reduce(
    (d, h, i) =>
      `${d}${i === 0 ? 'M' : 'L'}${i * 40} ${300 - h * 20} L${i * 40 + 40} ${300 - h * 20} `,
    '',
  );
  return `<svg viewBox="0 0 400 300" class="stairs" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">${bars}
    <path class="line" d="${line}" fill="none" stroke="#fff" stroke-width="3"/>
    <rect class="sol" x="356" y="16" width="28" height="28" fill="#f5b800"/></svg>`;
}

const BRAND =
  '<div class="brand"><svg viewBox="0 0 32 32"><rect width="32" height="32" fill="#172c7a"/><rect x="6" y="18" width="20" height="6" fill="#fff"/><rect x="6" y="8" width="8" height="8" fill="#f5b800"/></svg>Balcão</div>';

const BASE_CSS = `
  *{margin:0;box-sizing:border-box}
  html,body{width:100%;height:100%;background:#1f3a9e;color:#fff;font-family:'Archivo Variable',sans-serif;overflow:hidden}
  .brand{display:flex;align-items:center;gap:12px;font-stretch:78%;font-weight:700;opacity:0;animation:fade .5s .05s forwards}
  h1{font-stretch:78%;font-weight:800;letter-spacing:-.02em;line-height:.95;text-wrap:balance;opacity:0;
    transform:translateY(24px);animation:rise .7s .25s cubic-bezier(.16,1,.3,1) forwards}
  p{color:#c3cef2;line-height:1.35;text-wrap:pretty;opacity:0;transform:translateY(16px);
    animation:rise .7s .45s cubic-bezier(.16,1,.3,1) forwards}
  .link{display:inline-block;background:#f5b800;color:#15171c;font-weight:700;opacity:0;animation:fade .5s .8s forwards}
  .footer{color:#c3cef2;opacity:0;animation:fade .5s .9s forwards}
  .stairs{display:block;width:100%;height:100%}
  .bar{transform-box:fill-box;transform-origin:bottom;transform:scaleY(0);animation:grow .55s cubic-bezier(.16,1,.3,1) forwards}
  .line{stroke-dasharray:1400;stroke-dashoffset:1400;animation:draw 1s .5s ease-out forwards}
  .sol{transform-box:fill-box;transform-origin:center;transform:scale(0);animation:pop .4s 1.3s cubic-bezier(.34,1.56,.64,1) forwards}
  @keyframes grow{to{transform:scaleY(1)}}
  @keyframes draw{to{stroke-dashoffset:0}}
  @keyframes pop{to{transform:scale(1)}}
  @keyframes rise{to{opacity:1;transform:none}}
  @keyframes fade{to{opacity:1}}`;

/** Vertical (Instagram): texto entre as faixas que a interface do app cobre. */
const VERTICAL_CSS = `
  .card{height:100%;display:flex;flex-direction:column;padding:140px 32px 180px}
  .brand{font-size:28px}.brand svg{width:38px;height:38px}
  .text{flex:1;display:flex;flex-direction:column;justify-content:center}
  h1{font-size:72px}
  p{margin-top:20px;font-size:23px}
  .link{margin-top:28px;font-size:20px;padding:10px 14px;align-self:flex-start}
  .art{margin:0 -32px 18px}
  .art .stairs{height:auto}
  .footer{font-size:16px}`;

/** Horizontal (LinkedIn): texto à esquerda, escada à direita. */
const WIDE_CSS = `
  .card{height:100%;display:grid;grid-template-columns:1fr 520px;padding:56px 0 0 64px}
  .col{display:flex;flex-direction:column;justify-content:space-between;padding-bottom:52px;min-width:0}
  .brand{font-size:30px}.brand svg{width:40px;height:40px}
  h1{font-size:76px}
  p{margin-top:22px;font-size:26px;max-width:640px}
  .link{margin-top:28px;font-size:24px;padding:10px 16px}
  .footer{font-size:19px}
  .art{align-self:end;height:440px}`;

/**
 * @param {{ format: 'vertical' | 'wide', title: string, subtitle?: string, footer?: string, link?: string }} card
 */
export function cardHtml({ format, title, subtitle = '', footer = '', link = '' }) {
  const text = `<div class="text"><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}${
    link ? `<div class="link">${esc(link)}</div>` : ''
  }</div>`;
  const foot = footer ? `<div class="footer">${esc(footer)}</div>` : '<div></div>';
  const art = `<div class="art">${staircase()}</div>`;
  const body =
    format === 'vertical'
      ? `<div class="card">${BRAND}${text}${art}${foot}</div>`
      : `<div class="card"><div class="col">${BRAND}${text}${foot}</div>${art}</div>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  @font-face{font-family:'Archivo Variable';src:url(data:font/woff2;base64,${FONT}) format('woff2-variations');
    font-weight:100 900;font-stretch:62% 125%}
  ${BASE_CSS}${format === 'vertical' ? VERTICAL_CSS : WIDE_CSS}
  </style></head><body>${body}</body></html>`;
}

/** Grava o cartão animado por `seconds` segundos e devolve o caminho do vídeo. */
export async function playCard(context, card, seconds) {
  const page = await context.newPage();
  await page.setContent(cardHtml(card));
  await wait(seconds * 1000);
  const video = page.video();
  await page.close();
  return video.path();
}
