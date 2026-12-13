/**
 * Trilha sonora sintetizada para os vídeos: teclas, transições e o acorde de sucesso.
 * Tudo é gerado aqui (sem amostras de terceiros) e posicionado no instante exato de cada
 * evento registrado pelo editor, então o som acompanha o que aparece na tela.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { MASTER_CHAIN, findFfmpeg } from './recorder.mjs';

export const SAMPLE_RATE = 48_000;
const SR = SAMPLE_RATE;
const TAU = Math.PI * 2;

/** PRNG com semente: a mesma gravação sempre gera a mesma trilha. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────────────── Síntese ────────────────────────────────────
/** Filtro de variáveis de estado (Chamberlin): passa-faixa com frequência variável. */
function bandpass(input, freqAt, q = 1.4) {
  const out = new Float32Array(input.length);
  let low = 0;
  let band = 0;
  const damp = 1 / q;
  for (let i = 0; i < input.length; i++) {
    const f = 2 * Math.sin((Math.PI * Math.min(freqAt(i), SR / 7)) / SR);
    low += f * band;
    const high = input[i] - low - damp * band;
    band += f * high;
    out[i] = band;
  }
  return out;
}

function highpass(input, fc) {
  const out = new Float32Array(input.length);
  const a = Math.exp((-TAU * fc) / SR);
  let lp = 0;
  for (let i = 0; i < input.length; i++) {
    lp = (1 - a) * input[i] + a * lp;
    out[i] = input[i] - lp;
  }
  return out;
}

function noise(rng, n) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rng() * 2 - 1;
  return x;
}

const KEY = {
  char: { body: [205, 255], tau: 0.01, level: 0.5 },
  punct: { body: [240, 300], tau: 0.009, level: 0.46 },
  space: { body: [128, 155], tau: 0.017, level: 0.56, release: true },
  enter: { body: [108, 132], tau: 0.024, level: 0.78, release: true },
};

/** Tecla mecânica: estalo agudo, ressonância do plástico e o "toc" grave do curso. */
function keySound(rng, kind) {
  const spec = KEY[kind] ?? KEY.char;
  const n = Math.round(0.11 * SR);
  const out = new Float32Array(n);
  const click = highpass(noise(rng, n), 1800);
  const plastic = bandpass(noise(rng, n), () => 3200 + rng() * 900, 6);
  const f = spec.body[0] + rng() * (spec.body[1] - spec.body[0]);
  const vary = 0.85 + rng() * 0.3;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] =
      vary *
      spec.level *
      (click[i] * 0.55 * Math.exp(-t / 0.0011) +
        plastic[i] * 0.5 * Math.exp(-t / 0.004) +
        Math.sin(TAU * f * t) * 0.62 * Math.exp(-t / spec.tau));
  }
  if (spec.release) {
    // Barra de espaço e Enter soam de novo ao voltar.
    const at = Math.round((0.065 + rng() * 0.015) * SR);
    for (let i = at; i < n; i++) {
      const t = (i - at) / SR;
      out[i] += vary * spec.level * 0.3 * click[i - at] * Math.exp(-t / 0.0009);
    }
  }
  return out;
}

/** Sopro filtrado com a frequência subindo: troca de arquivo, abertura do terminal. */
function whoosh(rng, { seconds = 0.46, from = 500, to = 3200, level = 0.55 } = {}) {
  const n = Math.round(seconds * SR);
  const sweep = (i) => from * (to / from) ** (i / n);
  const channels = [0, 1].map(() => bandpass(noise(rng, n), sweep, 1.8));
  for (const ch of channels) {
    for (let i = 0; i < n; i++) {
      const x = i / n;
      const env = x < 0.4 ? Math.sin((x / 0.4) * (Math.PI / 2)) ** 2 : Math.exp(-(x - 0.4) * 7);
      ch[i] *= level * env;
    }
  }
  return channels;
}

/** Nota de sino: parciais 1, 2 e 3 com decaimento exponencial. */
function bell(freq, { seconds = 1.4, tau = 0.5, level = 0.3 } = {}) {
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const attack = Math.min(1, t / 0.004);
    out[i] =
      level *
      attack *
      (Math.sin(TAU * freq * t) * Math.exp(-t / tau) +
        0.32 * Math.sin(TAU * freq * 2 * t) * Math.exp(-t / (tau * 0.45)) +
        0.1 * Math.sin(TAU * freq * 3.01 * t) * Math.exp(-t / (tau * 0.25)));
  }
  return out;
}

/** Clique de mouse/trackpad: estalo curto e agudo, e a soltura logo depois. */
function mouseClick(rng) {
  const n = Math.round(0.1 * SR);
  const out = new Float32Array(n);
  const snap = highpass(noise(rng, n), 2500);
  const f = 1500 + rng() * 400;
  const release = Math.round((0.055 + rng() * 0.02) * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] =
      0.5 * snap[i] * Math.exp(-t / 0.0007) + 0.35 * Math.sin(TAU * f * t) * Math.exp(-t / 0.004);
    if (i >= release) {
      const r = (i - release) / SR;
      out[i] += 0.22 * snap[i - release] * Math.exp(-r / 0.0006);
    }
  }
  return out;
}

function tick(rng) {
  const n = Math.round(0.03 * SR);
  const out = new Float32Array(n);
  const f = 2100 + rng() * 700;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = 0.1 * Math.sin(TAU * f * t) * Math.exp(-t / 0.005);
  }
  return out;
}

/** Baque grave com queda de afinação, para a entrada do cartão de abertura. */
function thump() {
  const n = Math.round(0.5 * SR);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    phase += (TAU * (52 + 40 * Math.exp(-t / 0.05))) / SR;
    out[i] = 0.34 * Math.min(1, t / 0.003) * Math.sin(phase) * Math.exp(-t / 0.16);
  }
  return out;
}

// ───────────────────────────────── Mixagem ────────────────────────────────────
/**
 * Mantém o ritmo da digitação sem virar zumbido: o vídeo é acelerado (dezenas de
 * caracteres por segundo), então só parte das teclas soa, sempre coladas a uma tecla
 * real. Enter e a primeira tecla depois de uma pausa sempre soam.
 */
function thinKeys(cues, rng) {
  const kept = [];
  let last = -Infinity;
  let gap = 0.07;
  for (const cue of cues) {
    if (cue.type !== 'key') {
      kept.push(cue);
      continue;
    }
    const since = cue.t - last;
    const must = cue.key === 'enter' ? since >= 0.035 : since >= 0.18;
    if (must || since >= gap) {
      kept.push(cue);
      last = cue.t;
      gap = 0.055 + rng() * 0.035;
    }
  }
  return kept;
}

function thinTicks(cues) {
  let last = -Infinity;
  return cues.filter((cue) => {
    if (cue.type !== 'tick') return true;
    if (cue.t - last < 0.05) return false;
    last = cue.t;
    return true;
  });
}

/**
 * @param {{ duration: number, cues: { t: number, type: string, key?: string }[], seed?: number }} opts
 *   tipos: key (char|punct|space|enter), click, open, termopen, caption, tick, success,
 *   intro, outro
 * @returns {[Float32Array, Float32Array]} canais esquerdo e direito
 */
export function renderSoundtrack({ duration, cues, seed = 7 }) {
  const rng = mulberry32(seed);
  const n = Math.ceil(duration * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const add = (t, sig, { pan = 0, gain = 1 } = {}) => {
    const [a, b] = Array.isArray(sig) ? sig : [sig, sig];
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const start = Math.round(t * SR);
    for (let i = 0; i < a.length; i++) {
      const j = start + i;
      if (j < 0 || j >= n) continue;
      L[j] += a[i] * gl;
      R[j] += b[i] * gr;
    }
  };

  const sorted = thinTicks(
    thinKeys(
      [...cues].sort((x, y) => x.t - y.t),
      rng,
    ),
  );
  for (const cue of sorted) {
    switch (cue.type) {
      case 'key':
        add(cue.t, keySound(rng, cue.key), { pan: (rng() - 0.5) * 0.5 });
        break;
      case 'open':
        add(cue.t - 0.12, whoosh(rng, { from: 420, to: 3400 }));
        break;
      case 'termopen':
        add(cue.t - 0.05, whoosh(rng, { seconds: 0.4, from: 260, to: 1700, level: 0.44 }));
        break;
      case 'caption':
        add(cue.t, bell(1174.66, { seconds: 0.6, tau: 0.12, level: 0.1 }), { pan: 0.3 });
        break;
      case 'click':
        add(cue.t, mouseClick(rng), { pan: (rng() - 0.5) * 0.3 });
        break;
      case 'tick':
        add(cue.t, tick(rng), { pan: (rng() - 0.5) * 0.6 });
        break;
      case 'success':
        // Mi maior subindo: mi, si, mi. O momento "125 passed".
        [659.25, 987.77, 1318.51].forEach((f, i) =>
          add(cue.t + i * 0.085, bell(f, { level: 0.15 }), { pan: (i - 1) * 0.35 }),
        );
        break;
      case 'intro':
        add(cue.t, thump());
        add(cue.t + 0.05, whoosh(rng, { seconds: 0.7, from: 300, to: 2600, level: 0.3 }));
        break;
      case 'outro':
        add(cue.t - 0.1, whoosh(rng, { seconds: 0.55, from: 2600, to: 400, level: 0.3 }));
        [493.88, 659.25, 830.61].forEach((f, i) =>
          add(cue.t + 0.25 + i * 0.03, bell(f, { seconds: 2.6, tau: 0.95, level: 0.1 }), {
            pan: (i - 1) * 0.4,
          }),
        );
        break;
      default:
        break;
    }
  }

  // Saída suave no último segundo e pico em -1 dBFS.
  const fade = Math.round(0.9 * SR);
  for (let i = 0; i < fade; i++) {
    const g = 1 - i / fade;
    L[n - fade + i] *= g;
    R[n - fade + i] *= g;
  }
  let peak = 1e-9;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const norm = 0.89 / peak;
  for (let i = 0; i < n; i++) {
    L[i] *= norm;
    R[i] *= norm;
  }
  return [L, R];
}

/** WAV PCM 16 bits estéreo. */
export function writeWav(file, [L, R]) {
  const frames = L.length;
  const buf = Buffer.alloc(44 + frames * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 4, 40);
  const clamp = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < frames; i++) {
    buf.writeInt16LE(clamp(L[i]), 44 + i * 4);
    buf.writeInt16LE(clamp(R[i]), 46 + i * 4);
  }
  writeFileSync(file, buf);
}

/** Loudness integrada (LUFS) medida pelo ffmpeg (EBU R128). */
export function measureLufs(file) {
  const out = spawnSync(
    findFfmpeg(),
    ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const match = /I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(out.stderr.split('Summary:').pop() ?? '');
  if (!match) throw new Error(`Não consegui medir a loudness de ${file}`);
  return Number(match[1]);
}

/**
 * Ganho (dB) que leva a trilha à loudness alvo já passando pela masterização final. Os picos dos
 * cliques fazem o limitador comer parte do ganho, então ajusta em algumas rodadas.
 */
export function gainForLoudness(file, targetLufs) {
  let gain = targetLufs - measureLufs(file);
  const probe = file.replace(/\.wav$/, '-medida.wav');
  for (let round = 0; round < 3; round++) {
    spawnSync(findFfmpeg(), [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      '-af',
      `volume=${gain.toFixed(2)}dB,${MASTER_CHAIN}`,
      probe,
    ]);
    const miss = targetLufs - measureLufs(probe);
    if (Math.abs(miss) < 0.3) break;
    gain += miss;
  }
  return gain;
}

// ───────────────────────────────── Batidas ────────────────────────────────────
/** Decodifica o áudio (de um arquivo de áudio ou vídeo) em mono, float, `rate` Hz. */
export function decodeMono(file, rate = 4000) {
  const out = spawnSync(
    findFfmpeg(),
    ['-v', 'error', '-i', file, '-map', 'a:0', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'],
    { maxBuffer: 1 << 30 },
  );
  if (out.status !== 0) throw new Error(`Não consegui ler o áudio de ${file}`);
  const buf = out.stdout;
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
}

/**
 * Grade de pulsos fortes da música (bumbo e graves): período e fase que melhor batem
 * com os ataques abaixo de 180 Hz. Devolve os instantes de cada pulso.
 */
export function beatGrid(file) {
  const rate = 4000;
  const x = decodeMono(file, rate);
  const duration = x.length / rate;
  // Passa-faixa 30–180 Hz com dois filtros de um polo; envelope em janelas de 5 ms.
  const aHi = Math.exp((-TAU * 180) / rate);
  const aLo = Math.exp((-TAU * 30) / rate);
  let l1 = 0;
  let l2 = 0;
  const hop = 20;
  const env = [];
  let acc = 0;
  for (let i = 0; i < x.length; i++) {
    l1 = (1 - aHi) * x[i] + aHi * l1;
    l2 = (1 - aLo) * x[i] + aLo * l2;
    acc += (l1 - l2) ** 2;
    if ((i + 1) % hop === 0) {
      env.push(Math.sqrt(acc / hop));
      acc = 0;
    }
  }
  const dt = hop / rate;
  const onset = env.map((v, i) => (i ? Math.max(0, v - env[i - 1]) : 0));
  const score = (period, phase) => {
    let sum = 0;
    let count = 0;
    for (let t = phase; t < duration; t += period, count++) {
      const i = Math.round(t / dt);
      let peak = 0;
      for (let j = Math.max(0, i - 2); j <= i + 2 && j < onset.length; j++) {
        peak = Math.max(peak, onset[j]);
      }
      sum += peak;
    }
    return sum / Math.max(1, count);
  };
  let best = { s: -1, period: 0, phase: 0 };
  // Pulso forte entre 0,75 e 1,4 s (≈ 43–80 por minuto; em geral a cada 2 tempos). Passos
  // finos: 1 ms de erro no período já desloca a fase em 0,07 s ao fim de 70 pulsos.
  for (let period = 0.75; period <= 1.4; period += 0.001) {
    for (let phase = 0; phase < period; phase += 0.005) {
      const sc = score(period, phase);
      if (sc > best.s) best = { s: sc, period, phase };
    }
  }
  for (let period = best.period - 0.001; period <= best.period + 0.001; period += 0.0001) {
    for (let phase = best.phase - 0.01; phase <= best.phase + 0.01; phase += 0.001) {
      const sc = score(period, phase);
      if (sc > best.s) best = { s: sc, period, phase };
    }
  }
  const pulses = [];
  for (let t = best.phase; t < duration; t += best.period) pulses.push(t);
  return { period: best.period, phase: best.phase, pulses, duration };
}
