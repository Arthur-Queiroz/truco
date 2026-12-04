import type {
  EstadoJogoMsg,
  EstadoSalaMsg,
  EventoCliente,
  EventosJogoMsg,
  EventosServidor,
  MensagemChat,
  PayloadCliente,
  Perfil,
  Resposta,
  ResumoSala,
} from '@truco/shared';
import { useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import { perfilSalvo, token } from './local';

export interface Estado {
  conectado: boolean;
  jaConectou: boolean;
  /** O servidor fechou esta conexão (o jogo foi aberto em outra aba): não tenta reconectar sozinho. */
  desligado: boolean;
  rota: { tipo: 'home' } | { tipo: 'sala'; codigo: string };
  sala: EstadoSalaMsg | null;
  jogo: EstadoJogoMsg | null;
  /** Momento local em que o estado do jogo chegou (para o cronômetro). */
  jogoEm: number;
  chat: MensagemChat[];
  naoLidas: number;
  salas: ResumoSala[];
  aviso: string | null;
  toast: { id: number; texto: string } | null;
  entrando: boolean;
}

function rotaDaUrl(): Estado['rota'] {
  const m = location.pathname.match(/^\/s\/([A-Za-z0-9]{5})\/?$/);
  return m ? { tipo: 'sala', codigo: m[1].toUpperCase() } : { tipo: 'home' };
}

let estado: Estado = {
  conectado: false,
  jaConectou: false,
  desligado: false,
  rota: rotaDaUrl(),
  sala: null,
  jogo: null,
  jogoEm: 0,
  chat: [],
  naoLidas: 0,
  salas: [],
  aviso: null,
  toast: null,
  entrando: false,
};
const ouvintes = new Set<() => void>();

function mudar(p: Partial<Estado>) {
  estado = { ...estado, ...p };
  for (const o of ouvintes) o();
}

export function useEstado<T>(sel: (e: Estado) => T): T {
  return useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    () => sel(estado),
  );
}
export const lerEstado = () => estado;

// ---------- eventos efêmeros (animações, sinais, reações) ----------

type Efemero =
  | { tipo: 'jogo'; msg: EventosJogoMsg }
  | { tipo: 'sinal'; dados: EventosServidor['sinal'] }
  | { tipo: 'reacao'; dados: EventosServidor['reacao'] };
const ouvintesEfemeros = new Set<(e: Efemero) => void>();
export function ouvirEfemeros(fn: (e: Efemero) => void) {
  ouvintesEfemeros.add(fn);
  return () => {
    ouvintesEfemeros.delete(fn);
  };
}
const emitirEfemero = (e: Efemero) => ouvintesEfemeros.forEach((f) => f(e));

// ---------- conexão ----------

type Ouvintes = { [K in keyof EventosServidor]: (dados: EventosServidor[K]) => void };
export const socket: Socket<Ouvintes, Record<string, (...args: any[]) => void>> = io({ auth: { token: token() }, autoConnect: true });
let bootId: string | null = null;
let chatAberto = false;

export function setChatAberto(v: boolean) {
  chatAberto = v;
  if (v) mudar({ naoLidas: 0 });
}

let toastId = 0;
export function toast(texto: string) {
  const id = ++toastId;
  mudar({ toast: { id, texto } });
  setTimeout(() => {
    if (estado.toast?.id === id) mudar({ toast: null });
  }, 3500);
}

export function navegar(rota: Estado['rota'], substituir = false) {
  const url = rota.tipo === 'home' ? '/' : `/s/${rota.codigo}`;
  if (location.pathname !== url) history[substituir ? 'replaceState' : 'pushState'](null, '', url);
  mudar({ rota });
}

window.addEventListener('popstate', () => {
  const rota = rotaDaUrl();
  if (rota.tipo === 'home' && estado.sala) sair();
  mudar({ rota });
  if (rota.tipo === 'sala' && !estado.sala) entrarNaSala(rota.codigo);
});

function irParaHome(aviso: string | null) {
  mudar({ sala: null, jogo: null, chat: [], aviso, naoLidas: 0 });
  navegar({ tipo: 'home' }, true);
  socket.emit('home:assinar', {});
}

socket.on('connect', () => {
  mudar({ conectado: true, jaConectou: true, desligado: false });
  socket.emit('home:assinar', {});
  const r = estado.rota;
  if (r.tipo === 'sala' && perfilSalvo()) entrarNaSala(r.codigo, true);
});
socket.on('disconnect', (motivo) => mudar({ conectado: false, desligado: motivo === 'io server disconnect' }));

socket.on('ola', ({ bootId: novo }) => {
  const reiniciou = bootId !== null && bootId !== novo;
  bootId = novo;
  if (reiniciou && estado.sala) irParaHome('Servidor atualizado, crie uma nova sala.');
});

socket.on('home:salas', (salas) => mudar({ salas }));
socket.on('sala:estado', (sala) => {
  mudar({ sala });
  if (estado.rota.tipo !== 'sala' || estado.rota.codigo !== sala.codigo) navegar({ tipo: 'sala', codigo: sala.codigo });
});
socket.on('sala:historico', (chat) => mudar({ chat }));
socket.on('jogo:estado', (jogo) => mudar({ jogo, jogoEm: performance.now() }));
socket.on('jogo:eventos', (msg) => emitirEfemero({ tipo: 'jogo', msg }));
socket.on('chat:mensagem', (m) => {
  mudar({ chat: [...estado.chat.slice(-99), m], naoLidas: chatAberto ? 0 : estado.naoLidas + 1 });
});
socket.on('sinal', (dados) => emitirEfemero({ tipo: 'sinal', dados }));
socket.on('reacao', (dados) => emitirEfemero({ tipo: 'reacao', dados }));
socket.on('sala:encerrada', ({ motivo }) => {
  const textos = {
    expulso: 'Você foi removido da sala.',
    sala_apagada: 'A sala foi fechada.',
    reinicio: 'Servidor atualizado, crie uma nova sala.',
    sessao_substituida: 'Você abriu o jogo em outra aba. Esta aba foi desconectada.',
  } as const;
  salaParaRetomar = motivo === 'sessao_substituida' ? (estado.sala?.codigo ?? null) : null;
  irParaHome(textos[motivo]);
});

// ---------- ações ----------

export async function pedir<E extends EventoCliente>(evento: E, payload: PayloadCliente<E>, silencioso = false) {
  let r: Resposta<any>;
  try {
    r = await socket.timeout(6000).emitWithAck(evento, payload ?? {});
  } catch {
    r = { ok: false, erro: { codigo: 'rede', mensagem: 'Sem resposta do servidor. Verifique a conexão.' } };
  }
  if (!r.ok && !silencioso && r.erro.codigo !== 'versao') toast(r.erro.mensagem);
  return r;
}

export async function entrarNaSala(codigo: string, silencioso = false) {
  const perfil = perfilSalvo();
  if (!perfil) return;
  mudar({ entrando: true });
  const r = await pedir('sala:entrar', { codigo, perfil }, true);
  mudar({ entrando: false });
  if (!r.ok) {
    if (silencioso && r.erro.codigo === 'rede') return;
    irParaHome(r.erro.codigo === 'sala_inexistente' ? `Sala ${codigo} não encontrada. Confira o código.` : r.erro.mensagem);
  }
}

export async function criarSala(perfil: Perfil, config: PayloadCliente<'sala:criar'>['config']) {
  return pedir('sala:criar', { perfil, config });
}

export function sair() {
  socket.emit('sala:sair', {});
  irParaHome(null);
}

export function limparAviso() {
  mudar({ aviso: null });
}

/** Volta a usar esta aba depois de o jogo ter sido aberto em outra (a outra é que passa a ser desconectada). */
let salaParaRetomar: string | null = null;
export function usarEstaAba() {
  mudar({ aviso: null });
  // Ao conectar, o handler de 'connect' entra de novo na sala da rota atual.
  if (salaParaRetomar) navegar({ tipo: 'sala', codigo: salaParaRetomar }, true);
  salaParaRetomar = null;
  socket.connect();
}
