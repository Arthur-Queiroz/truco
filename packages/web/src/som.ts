/** Efeitos sintetizados com Web Audio: sem arquivos externos nem licenças. */
import { mudoSalvo, salvarMudo } from './local';

let ctx: AudioContext | null = null;
let mudo = mudoSalvo();

function audio() {
  if (mudo) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const estaMudo = () => mudo;
export function alternarMudo() {
  mudo = !mudo;
  salvarMudo(mudo);
  return mudo;
}

function ruido(a: AudioContext, inicio: number, dur: number, freq: number, vol: number) {
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const filtro = a.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = freq;
  filtro.Q.value = 0.8;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(filtro).connect(g).connect(a.destination);
  src.start(inicio);
}

function tom(a: AudioContext, inicio: number, freq: number, dur: number, vol: number, tipo: OscillatorType = 'sine', ate?: number) {
  const o = a.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, inicio);
  if (ate) o.frequency.exponentialRampToValueAtTime(ate, inicio + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, inicio);
  g.gain.exponentialRampToValueAtTime(vol, inicio + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);
  o.connect(g).connect(a.destination);
  o.start(inicio);
  o.stop(inicio + dur + 0.05);
}

export const som = {
  distribuir(qtd = 6) {
    const a = audio();
    if (!a) return;
    for (let i = 0; i < qtd; i++) ruido(a, a.currentTime + i * 0.09, 0.06, 2400, 0.35);
  },
  jogar() {
    const a = audio();
    if (!a) return;
    ruido(a, a.currentTime, 0.09, 1600, 0.5);
    tom(a, a.currentTime, 140, 0.08, 0.15, 'triangle');
  },
  truco() {
    const a = audio();
    if (!a) return;
    const t = a.currentTime;
    tom(a, t, 90, 0.35, 0.5, 'sine', 50);
    ruido(a, t, 0.25, 300, 0.6);
    tom(a, t + 0.05, 220, 0.45, 0.12, 'sawtooth', 330);
    tom(a, t + 0.05, 277, 0.45, 0.1, 'sawtooth', 415);
  },
  ponto() {
    const a = audio();
    if (!a) return;
    ruido(a, a.currentTime, 0.18, 4200, 0.25);
    tom(a, a.currentTime + 0.15, 880, 0.3, 0.12);
  },
  suaVez() {
    const a = audio();
    if (!a) return;
    tom(a, a.currentTime, 660, 0.18, 0.12);
    tom(a, a.currentTime + 0.12, 990, 0.25, 0.12);
  },
  vitoria() {
    const a = audio();
    if (!a) return;
    [523, 659, 784, 1047].forEach((f, i) => tom(a, a.currentTime + i * 0.12, f, 0.35, 0.14, 'triangle'));
  },
  derrota() {
    const a = audio();
    if (!a) return;
    [392, 330, 262].forEach((f, i) => tom(a, a.currentTime + i * 0.18, f, 0.35, 0.12, 'triangle'));
  },
};
