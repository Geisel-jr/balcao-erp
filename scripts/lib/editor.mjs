/**
 * Editor de código animado para o vídeo "código por trás do Balcão".
 *
 * Uma página HTML que reproduz uma linha do tempo: abrir arquivo, digitar o código real
 * (já colorido pelo Shiki) caractere a caractere, rodar um comando no terminal e mostrar a
 * saída. É uma reconstituição em velocidade acelerada, indicada na barra de status.
 */
/* global window, document */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ARCHIVO = readFileSync(
  fileURLToPath(
    new URL(
      '../../node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2',
      import.meta.url,
    ),
  ),
).toString('base64');

/** Motor que roda dentro da página (serializado com toString). */
function engine(timeline, speedLabel, speed) {
  const $ = (sel) => document.querySelector(sel);
  // Relógio virtual: cada espera mira um instante absoluto. Se o navegador atrasar um
  // timer (máquina ocupada, timers de baixa resolução no Windows), as próximas esperas
  // encurtam e o vídeo mantém a mesma duração.
  let clock = performance.now();
  const sleep = (ms) => {
    clock = Math.max(clock + ms, performance.now() - 250);
    const wait = clock - performance.now();
    return wait > 0 ? new Promise((r) => setTimeout(r, wait)) : Promise.resolve();
  };
  // Só a digitação acelera; as pausas de leitura ficam no tempo real.
  const typing = (ms) => sleep(ms / speed);
  const rand = (a, b) => a + Math.random() * (b - a);
  const code = $('#code');
  // Referência fixa: limpar o código ao abrir outro arquivo tira o cursor do DOM.
  const cursor = $('#cursor');
  const term = $('#term-body');
  let line = 0;
  let col = 0;
  // Linha do tempo para a trilha sonora: cada tecla e evento com o horário do relógio.
  const events = [{ type: 'boot', t: Date.now() }];
  window.__events = events;
  const log = (type, extra) => events.push({ type, t: Date.now(), ...extra });

  const status = () => {
    $('#pos').textContent = `Ln ${line}, Col ${col + 1}`;
  };
  $('#speed').textContent = speedLabel;

  function setCaption(c) {
    const box = $('#caption');
    if (!c) return box.classList.remove('on');
    if (box.querySelector('b').textContent !== c.title) log('caption');
    box.querySelector('b').textContent = c.title;
    box.querySelector('span').textContent = c.sub ?? '';
    box.classList.add('on');
  }

  function open(step) {
    log('open');
    document.querySelectorAll('.tree [data-path]').forEach((el) => {
      el.classList.toggle('active', el.dataset.path === step.path);
    });
    document.querySelectorAll('.tabs .tab').forEach((t) => t.classList.remove('active'));
    let tab = document.querySelector(`.tabs .tab[data-path="${step.path}"]`);
    if (!tab) {
      tab = document.createElement('div');
      tab.className = 'tab';
      tab.dataset.path = step.path;
      tab.innerHTML = `<i style="background:${step.icon}"></i>${step.name}`;
      $('.tabs').appendChild(tab);
    }
    tab.classList.add('active');
    $('#crumbs').textContent = step.path.split('/').join('  ›  ');
    $('#lang').textContent = step.langLabel;
    $('#title').textContent = `${step.name} — balcao-erp`;
    code.innerHTML = '';
    code.scrollTop = 0;
    line = 0;
    col = 0;
    status();
  }

  function newLine() {
    if (line > 0) log('key', { key: 'enter' });
    line += 1;
    col = 0;
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span class="ln">${line}</span><span class="src"></span>`;
    code.appendChild(row);
    row.querySelector('.src').appendChild(cursor);
    const lh = row.offsetHeight;
    const bottom = row.offsetTop + lh;
    if (bottom > code.scrollTop + code.clientHeight - lh * 3)
      code.scrollTop = bottom - code.clientHeight + lh * 4;
    status();
    return row.querySelector('.src');
  }

  async function typeLines(lines) {
    for (const tokens of lines) {
      const src = newLine();
      let typedOnLine = 0;
      for (const t of tokens) {
        const span = document.createElement('span');
        span.style.color = t.color;
        if (t.italic) span.style.fontStyle = 'italic';
        src.insertBefore(span, cursor);
        // Recuo e alinhamentos (2+ espaços) entram de uma vez, como o editor faz.
        const parts = t.content.match(/ {2,}|[^ ]| /g) ?? [];
        for (const part of parts) {
          span.textContent += part;
          col += part.length;
          if (part.trim() === '') {
            if (part.length > 1 || typedOnLine === 0) continue;
          }
          typedOnLine += 1;
          log('key', {
            key: part === ' ' ? 'space' : /[A-Za-z0-9À-ú]/.test(part) ? 'char' : 'punct',
          });
          status();
          await typing(rand(12, 30) + (/[({[;,.:=]/.test(part) ? 18 : 0));
        }
      }
      await typing(typedOnLine === 0 ? 40 : rand(70, 140) + (Math.random() < 0.15 ? 260 : 0));
    }
  }

  async function terminal(step) {
    // O painel fica recolhido até o primeiro comando; abre e mantém a última linha à vista.
    if (!document.body.classList.contains('term-open')) {
      document.body.classList.add('term-open');
      log('termopen');
      await sleep(520);
      code.scrollTop = code.scrollHeight;
    }
    const row = document.createElement('div');
    row.className = 'tline';
    row.innerHTML =
      '<span class="prompt">PS balcao-erp&gt;</span> <span class="cmd"></span><span class="tcursor"></span>';
    term.appendChild(row);
    term.scrollTop = term.scrollHeight;
    const cmd = row.querySelector('.cmd');
    for (const ch of step.command) {
      cmd.textContent += ch;
      log('key', { key: ch === ' ' ? 'space' : 'char' });
      await typing(rand(35, 80));
    }
    await sleep(450);
    row.querySelector('.tcursor').remove();
    log('key', { key: 'enter' });
    for (const out of step.output) {
      const o = document.createElement('div');
      o.className = `tline ${out.kind ?? ''}`;
      o.textContent = out.text;
      log('line', { kind: out.kind ?? '', text: out.text });
      term.appendChild(o);
      term.scrollTop = term.scrollHeight;
      await typing(out.delay ?? 28);
    }
  }

  (async () => {
    // Marcador de sincronia: tela amarela que some num instante registrado. O roteiro
    // acha essa virada no vídeo bruto e corta o trecho logo depois, fora do vídeo final.
    const mark = document.createElement('div');
    mark.style.cssText = 'position:fixed;inset:0;z-index:99;background:#f5b800';
    document.body.appendChild(mark);
    await sleep(400);
    mark.remove();
    log('sync');
    await sleep(700);
    for (const step of timeline) {
      if (step.type === 'open') open(step);
      if (step.type === 'caption') setCaption(step.caption);
      if (step.type === 'type') await typeLines(step.lines);
      if (step.type === 'pause') await sleep(step.ms);
      if (step.type === 'terminal') await terminal(step);
    }
    log('end');
    window.__done = true;
  })();
}

const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** JSON seguro dentro de <script>: um "</script>" no código não fecha a tag. */
const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/**
 * Retrato (Reels/Stories, 540×960 CSS): sem a árvore de arquivos, código com quebra de
 * linha, legenda num bloco fixo acima do editor e margens livres onde o Instagram
 * desenha a própria interface (topo e rodapé).
 */
const VERTICAL_CSS = `
  body{display:flex;flex-direction:column;padding:104px 12px 150px;background:#0b0d10}
  #caption{position:static;width:auto;max-width:none;min-height:96px;margin-bottom:12px;padding:12px 16px 12px 14px;box-shadow:none}
  #caption b{font-size:21px}#caption span{font-size:13px}
  .win{flex:1;min-height:0;height:auto;border:1px solid #20242c;grid-template-rows:26px 1fr 20px}
  .titlebar{font-size:10.5px}.dots i{width:9px;height:9px}
  .main{grid-template-columns:1fr}.side{display:none}
  .work{grid-template-rows:30px 20px 1fr 26px}
  .term-open .work{grid-template-rows:30px 20px 1fr 300px}
  .tab{flex:0 1 auto;min-width:0;padding:0 10px;font-size:11px;white-space:nowrap;overflow:hidden}
  #crumbs{font-size:10px;padding:4px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #code{font-size:11.6px;line-height:17px}
  .row{min-height:17px}.ln{width:34px;padding-right:10px}
  .src{white-space:pre-wrap;overflow-wrap:anywhere;min-width:0;padding-right:8px}
  #cursor{height:15px;margin-bottom:-3px}
  .ptabs{gap:14px;padding:0 12px;font-size:10px}
  #term-body{padding:4px 12px;font-size:10.2px;line-height:14.5px}
  .tline{overflow:hidden;text-overflow:ellipsis}
  .status{gap:12px;font-size:10px;padding:0 10px}.status .wide-only{display:none}
`;

/**
 * @param {{ tree: { path?: string, label: string, depth: number, dir?: boolean, icon?: string }[],
 *   timeline: object[], speedLabel: string, branch: string, layout?: 'wide' | 'vertical',
 *   speed?: number }} data  `speed` divide só os tempos de digitação.
 */
export function editorHtml({ tree, timeline, speedLabel, branch, layout = 'wide', speed = 1 }) {
  const treeHtml = tree
    .map(
      (n) =>
        `<div class="node${n.dir ? ' dir' : ''}" ${n.path ? `data-path="${esc(n.path)}"` : ''} style="padding-left:${10 + n.depth * 14}px">${
          n.dir
            ? '<span class="chev">▾</span>'
            : `<i style="background:${n.icon ?? '#626877'}"></i>`
        }${esc(n.label)}</div>`,
    )
    .join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  @font-face{font-family:'Archivo Variable';src:url(data:font/woff2;base64,${ARCHIVO}) format('woff2-variations');
    font-weight:100 900;font-stretch:62% 125%}
  *{margin:0;box-sizing:border-box}
  html,body{height:100%;background:#0f1115;color:#c9d1d9;overflow:hidden;font-family:'Archivo Variable',system-ui,sans-serif}
  .win{height:100%;display:grid;grid-template-rows:30px 1fr 22px}
  .titlebar{display:flex;align-items:center;justify-content:center;position:relative;background:#0b0d10;color:#8b949e;font-size:12px;border-bottom:1px solid #20242c}
  .dots{position:absolute;left:12px;display:flex;gap:7px}.dots i{width:11px;height:11px;border-radius:50%;background:#3a3f4b}
  .main{display:grid;grid-template-columns:300px 1fr;min-height:0}
  .side{background:#12151a;border-right:1px solid #20242c;padding:8px 0;font-size:12.5px;overflow:hidden}
  .side h6{font-size:10.5px;letter-spacing:.02em;color:#8b949e;font-weight:600;padding:2px 12px 8px}
  .node{display:flex;align-items:center;gap:7px;height:20px;white-space:nowrap;color:#aeb6c2}
  .node.dir{color:#c9d1d9}.chev{width:10px;color:#6e7681;font-size:10px}
  .node i{width:8px;height:8px;flex:none}
  .node.active{background:#1f3a9e;color:#fff;box-shadow:inset 2px 0 0 #f5b800}
  .work{display:grid;grid-template-rows:34px 24px 1fr 28px;min-width:0;min-height:0;transition:grid-template-rows .5s cubic-bezier(.16,1,.3,1)}
  .term-open .work{grid-template-rows:34px 24px 1fr 210px}
  .tabs{display:flex;background:#0f1115;border-bottom:1px solid #20242c}
  .tab{display:flex;align-items:center;gap:7px;padding:0 14px;font-size:12.5px;color:#8b949e;border-right:1px solid #20242c}
  .tab i{width:8px;height:8px}.tab.active{background:#15171c;color:#e6edf3;box-shadow:inset 0 2px 0 #f5b800}
  #crumbs{font-size:11.5px;color:#8b949e;padding:5px 16px;background:#15171c}
  #code{background:#15171c;overflow:hidden;padding:6px 0 0;font:14px/21px 'Cascadia Mono','Consolas',monospace;position:relative}
  .row{display:flex;min-height:21px}
  .ln{width:52px;flex:none;text-align:right;padding-right:18px;color:#4b5263;user-select:none}
  .src{white-space:pre}
  #cursor{display:inline-block;width:2px;height:18px;margin-bottom:-4px;background:#f5b800;animation:blink 1s steps(1) infinite}
  @keyframes blink{50%{opacity:0}}
  .panel{border-top:1px solid #20242c;background:#0f1115;display:grid;grid-template-rows:28px 1fr;min-height:0}
  .ptabs{display:flex;gap:18px;padding:0 16px;align-items:center;font-size:11px;letter-spacing:.02em;color:#6e7681}
  .ptabs b{color:#e6edf3;font-weight:600;box-shadow:0 2px 0 #f5b800;padding-bottom:5px;margin-top:6px}
  #term-body{overflow:hidden;padding:4px 16px;font:12.5px/18px 'Cascadia Mono','Consolas',monospace;color:#c9d1d9}
  .tline{white-space:pre}.prompt{color:#7aa2f7}.cmd{color:#e6edf3}
  .tcursor{display:inline-block;width:8px;height:15px;margin-bottom:-3px;background:#c9d1d9;animation:blink 1s steps(1) infinite}
  .tline.ok{color:#8ccf7e}.tline.dim{color:#6e7681}.tline.sum{color:#e6edf3;font-weight:700}.tline.pass{color:#8ccf7e;font-weight:700}
  .status{display:flex;align-items:center;gap:18px;padding:0 12px;background:#1f3a9e;color:#fff;font-size:11.5px}
  .status .sp{flex:1}.status #speed{background:#f5b800;color:#15171c;font-weight:700;padding:1px 6px}
  #caption{position:fixed;left:10px;bottom:32px;width:280px;z-index:5;display:flex;gap:12px;align-items:flex-start;background:#1f3a9e;
    color:#fff;padding:14px 20px 14px 16px;box-shadow:0 18px 40px -16px rgb(0 0 0/.7);opacity:0;transform:translateY(8px);
    transition:opacity .3s,transform .4s cubic-bezier(.16,1,.3,1)}
  #caption.on{opacity:1;transform:none}
  #caption i{flex:none;width:14px;height:14px;margin-top:6px;background:#f5b800}
  #caption b{display:block;font-size:20px;line-height:1.12;font-weight:700;font-stretch:78%;letter-spacing:-.01em}
  #caption span{display:block;margin-top:4px;font-size:13px;line-height:1.4;color:#c3cef2}
  ${layout === 'vertical' ? VERTICAL_CSS : ''}
  </style></head><body>
  <div id="caption"><i></i><div><b></b><span></span></div></div>
  <div class="win">
    <div class="titlebar"><div class="dots"><i></i><i></i><i></i></div><span id="title">balcao-erp</span></div>
    <div class="main">
      <aside class="side"><h6>EXPLORADOR · BALCAO-ERP</h6><div class="tree">${treeHtml}</div></aside>
      <section class="work">
        <div class="tabs"></div>
        <div id="crumbs"></div>
        <div id="code"><span id="cursor"></span></div>
        <div class="panel"><div class="ptabs"><span>PROBLEMAS</span><span>SAÍDA</span><b>TERMINAL</b></div><div id="term-body"></div></div>
      </section>
    </div>
    <div class="status"><span>⑂ ${esc(branch)}</span><span class="wide-only">0 problemas</span><span class="sp"></span><span id="pos">Ln 1, Col 1</span><span class="wide-only">UTF-8</span><span class="wide-only">LF</span><span id="lang"></span><span id="speed"></span></div>
  </div>
  <script>(${engine.toString()})(${safeJson(timeline)}, ${safeJson(speedLabel)}, ${Number(speed)});</script>
  </body></html>`;
}
