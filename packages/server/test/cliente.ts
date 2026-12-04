import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { EstadoJogoMsg, EstadoSalaMsg, Perfil, Resposta } from '@truco/shared';
import { io, type Socket } from 'socket.io-client';
import { criarApp } from '../src/app';
import type { Tempos } from '../src/config';

export const TEMPOS_TESTE: Partial<Tempos> = {
  jogada: 400,
  resposta: 400,
  reconexao: 300,
  salaVazia: 500,
  bot: 5,
  fimMao: 5,
  graca: { distribuiu: 0, rodada: 0, padrao: 0 },
};

export async function subirServidor(tempos: Partial<Tempos> = TEMPOS_TESTE) {
  const app = criarApp({ tempos });
  await new Promise<void>((r) => app.http.listen(0, r));
  const url = `http://localhost:${(app.http.address() as AddressInfo).port}`;
  return {
    ...app,
    url,
    fechar: async () => {
      app.gerente.encerrar();
      app.io.close();
      await new Promise((r) => app.http.close(r));
    },
  };
}

export const perfil = (apelido: string): Perfil => ({ apelido, avatar: { rosto: 0, chapeu: 0, cor: 0 } });

export class Cliente {
  socket: Socket;
  mensagens: { evento: string; dados: any }[] = [];
  sala: EstadoSalaMsg | null = null;
  jogo: EstadoJogoMsg | null = null;
  private ouvintes = new Set<() => void>();

  constructor(
    public url: string,
    public token: string = randomUUID(),
  ) {
    this.socket = io(url, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.onAny((evento, dados) => {
      this.mensagens.push({ evento, dados });
      if (evento === 'sala:estado') this.sala = dados;
      if (evento === 'jogo:estado') this.jogo = dados;
      for (const o of this.ouvintes) o();
    });
  }

  async pronto() {
    if (!this.socket.connected) await new Promise((r) => this.socket.once('connect', () => r(null)));
    return this;
  }

  pedir(evento: string, payload: unknown = {}): Promise<Resposta<any>> {
    return this.socket.timeout(3000).emitWithAck(evento, payload);
  }

  async ok(evento: string, payload: unknown = {}) {
    const r = await this.pedir(evento, payload);
    if (!r.ok) throw new Error(`${evento}: ${r.erro.codigo} ${r.erro.mensagem}`);
    return r.dados;
  }

  esperar(cond: () => boolean, ms = 5000, nome = 'condição'): Promise<void> {
    if (cond()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.ouvintes.delete(ver);
        reject(new Error(`timeout esperando ${nome}`));
      }, ms);
      const ver = () => {
        if (cond()) {
          clearTimeout(t);
          this.ouvintes.delete(ver);
          resolve();
        }
      };
      this.ouvintes.add(ver);
    });
  }

  get eu() {
    return this.sala?.membros.find((m) => m.id === this.sala?.euId);
  }

  fechar() {
    this.socket.disconnect();
  }
}

/** Cria sala com `n` jogadores sentados nas cadeiras 0..n-1; o primeiro é o criador. */
export async function mesaCheia(url: string, formato: '1x1' | '2x2' | '3x3', extra: Record<string, unknown> = {}) {
  const n = { '1x1': 2, '2x2': 4, '3x3': 6 }[formato];
  const clientes = await Promise.all(Array.from({ length: n }, () => new Cliente(url).pronto()));
  const { codigo } = await clientes[0].ok('sala:criar', {
    perfil: perfil('Jogador0'),
    config: { formato, baralho: 'sujo', visibilidade: 'publica', tempo: false, ...extra },
  });
  for (let i = 1; i < n; i++) await clientes[i].ok('sala:entrar', { codigo, perfil: perfil(`Jogador${i}`) });
  for (let i = 0; i < n; i++) await clientes[i].ok('sala:sentar', { assento: i });
  return { clientes, codigo };
}
