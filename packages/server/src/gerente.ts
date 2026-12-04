import { randomBytes, randomInt } from 'node:crypto';
import {
  ALFABETO_CODIGO,
  type EventoCliente,
  type EventosServidor,
  type Resposta,
  TAMANHO_CODIGO,
  esquemas,
} from '@truco/shared';
import type { Server, Socket } from 'socket.io';
import type { z } from 'zod';
import { LIMITES, TEMPOS_PADRAO, type Tempos } from './config';
import { ErroSala, Sala } from './sala';

export interface OpcoesGerente {
  tempos?: Partial<Tempos>;
  log?: (evento: string, dados?: Record<string, unknown>) => void;
}

const TOKEN_VALIDO = /^[A-Za-z0-9_-]{16,64}$/;

type Ack = (r: Resposta) => void;

/** Janela deslizante simples. */
class Limite {
  private marcas: number[] = [];
  constructor(
    private max: number,
    private janelaMs: number,
  ) {}
  permitir() {
    const agora = Date.now();
    this.marcas = this.marcas.filter((t) => agora - t < this.janelaMs);
    if (this.marcas.length >= this.max) return false;
    this.marcas.push(agora);
    return true;
  }
}

export class Gerente {
  readonly bootId = randomBytes(6).toString('hex');
  private salas = new Map<string, Sala>();
  private socketDoToken = new Map<string, Socket>();
  private salaDoToken = new Map<string, string>();
  private limitesChat = new Map<string, Limite>();
  private limitesCriar = new Map<string, Limite>();
  private timerHome: ReturnType<typeof setTimeout> | null = null;
  private tempos: Tempos;
  private log: NonNullable<OpcoesGerente['log']>;

  constructor(
    private io: Server,
    opcoes: OpcoesGerente = {},
  ) {
    this.tempos = { ...TEMPOS_PADRAO, ...opcoes.tempos };
    this.log = opcoes.log ?? (() => {});
    io.on('connection', (s) => this.conectar(s));
  }

  get totalSalas() {
    return this.salas.size;
  }

  private aleatorio = () => randomInt(0, 2 ** 32) / 2 ** 32;
  private novoId = () => randomBytes(8).toString('base64url');

  private novoCodigo() {
    for (;;) {
      let c = '';
      for (let i = 0; i < TAMANHO_CODIGO; i++) c += ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)];
      if (!this.salas.has(c)) return c;
    }
  }

  listaPublica() {
    return [...this.salas.values()]
      .filter((s) => s.config.visibilidade === 'publica' && s.conectados() > 0)
      .sort((a, b) => b.criadaEm - a.criadaEm)
      .map((s) => s.resumo());
  }

  private avisarHome = () => {
    if (this.timerHome) return;
    this.timerHome = setTimeout(() => {
      this.timerHome = null;
      this.io.to('home').emit('home:salas', this.listaPublica());
    }, 250);
  };

  private apagarSala = (codigo: string) => {
    const sala = this.salas.get(codigo);
    if (!sala || sala.conectados() > 0) return;
    sala.destruir();
    this.salas.delete(codigo);
    for (const [t, c] of this.salaDoToken) if (c === codigo) this.salaDoToken.delete(t);
    this.log('sala_apagada', { sala: codigo, total: this.salas.size });
    this.avisarHome();
  };

  private criarSala(config: Sala['config']) {
    if (this.salas.size >= LIMITES.salas) throw new ErroSala('limite', 'Muitas salas abertas agora; tente mais tarde');
    const codigo = this.novoCodigo();
    const sala = new Sala(codigo, config, {
      tempos: this.tempos,
      aleatorio: this.aleatorio,
      novoId: this.novoId,
      aoMudar: this.avisarHome,
      aoEsvaziar: this.apagarSala,
      aoDesvincular: (token) => {
        if (this.salaDoToken.get(token) === codigo) this.salaDoToken.delete(token);
      },
      log: (e, d) => this.log(e, d),
    });
    this.salas.set(codigo, sala);
    this.log('sala_criada', { sala: codigo, formato: config.formato, total: this.salas.size });
    return sala;
  }

  private salaDe(token: string) {
    const codigo = this.salaDoToken.get(token);
    const sala = codigo ? this.salas.get(codigo) : undefined;
    if (!sala) throw new ErroSala('sem_sala', 'Você não está em uma sala');
    return sala;
  }

  private sairDaAtual(token: string, exceto?: string) {
    const codigo = this.salaDoToken.get(token);
    if (!codigo || codigo === exceto) return;
    this.salas.get(codigo)?.sair(token);
    this.salaDoToken.delete(token);
  }

  private conectar(socket: Socket) {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !TOKEN_VALIDO.test(token)) {
      socket.disconnect(true);
      return;
    }
    socket.data.token = token;
    socket.emit('ola', { bootId: this.bootId } satisfies EventosServidor['ola']);

    // Mesmo jogador em outra aba: a mais recente assume.
    const anterior = this.socketDoToken.get(token);
    this.socketDoToken.set(token, socket);
    if (anterior && anterior.id !== socket.id) {
      const codigo = this.salaDoToken.get(token);
      if (codigo) this.salas.get(codigo)?.reconectar(token, socket);
      anterior.emit('sala:encerrada', { motivo: 'sessao_substituida' });
      anterior.disconnect(true);
    }

    const geral = new Limite(LIMITES.acoesPorSegundo, 1000);

    const on = <E extends EventoCliente>(evento: E, fn: (dados: z.output<(typeof esquemas)[E]>) => unknown) => {
      socket.on(evento as string, (payload: unknown, ack?: Ack) => {
        const responder = typeof ack === 'function' ? ack : () => {};
        if (!geral.permitir()) {
          responder({ ok: false, erro: { codigo: 'devagar', mensagem: 'Calma! Muitas ações seguidas' } });
          return;
        }
        const r = esquemas[evento].safeParse(payload ?? undefined);
        if (!r.success) {
          responder({ ok: false, erro: { codigo: 'invalido', mensagem: 'Dados inválidos' } });
          return;
        }
        try {
          const dados = fn(r.data as z.output<(typeof esquemas)[E]>);
          responder({ ok: true, dados });
        } catch (e) {
          if (e instanceof ErroSala) responder({ ok: false, erro: { codigo: e.codigo, mensagem: e.message } });
          else {
            this.log('erro', { evento, mensagem: (e as Error).message });
            responder({ ok: false, erro: { codigo: 'interno', mensagem: 'Algo deu errado' } });
          }
        }
      });
    };

    on('home:assinar', () => {
      socket.join('home');
      socket.emit('home:salas', this.listaPublica());
    });
    on('home:cancelar', () => {
      socket.leave('home');
    });

    on('sala:criar', ({ perfil, config }) => {
      const lim = this.limitesCriar.get(token) ?? new Limite(LIMITES.criarPorJanela, LIMITES.criarJanelaMs);
      this.limitesCriar.set(token, lim);
      if (!lim.permitir()) throw new ErroSala('devagar', 'Você criou salas demais; espere um pouco');
      this.sairDaAtual(token);
      const sala = this.criarSala({ ...config, nome: config.nome ?? `Mesa de ${perfil.apelido}`.slice(0, 30) });
      this.salaDoToken.set(token, sala.codigo);
      sala.entrar(token, perfil, socket);
      return { codigo: sala.codigo };
    });

    on('sala:entrar', ({ codigo, perfil }) => {
      const sala = this.salas.get(codigo);
      if (!sala) throw new ErroSala('sala_inexistente', 'Sala não encontrada');
      this.sairDaAtual(token, codigo);
      sala.entrar(token, perfil, socket);
      this.salaDoToken.set(token, codigo);
      return { codigo };
    });

    on('sala:sair', () => this.sairDaAtual(token));

    on('sala:sentar', ({ assento }) => this.salaDe(token).sentar(token, assento));
    on('sala:configurar', (parcial) => this.salaDe(token).configurar(token, parcial));
    on('sala:mover', ({ membroId, assento }) => this.salaDe(token).mover(token, membroId, assento));
    on('sala:expulsar', ({ membroId }) => this.salaDe(token).expulsar(token, membroId));
    on('sala:embaralhar', () => this.salaDe(token).embaralhar(token));
    on('sala:bot', ({ assento, bot }) => this.salaDe(token).definirBot(token, assento, bot));
    on('sala:iniciar', () => this.salaDe(token).iniciar(token));
    on('sala:revanche', () => this.salaDe(token).revanche(token));
    on('sala:lobby', () => this.salaDe(token).voltarAoLobby(token));
    on('sala:encerrarPartida', () => this.salaDe(token).voltarAoLobby(token));
    on('sala:pedirCadeira', ({ assento }) => this.salaDe(token).pedirCadeira(token, assento));
    on('sala:decidirCadeira', ({ pedidoId, aprovar }) => this.salaDe(token).decidirCadeira(token, pedidoId, aprovar));

    on('jogo:jogar', ({ posicao, encoberta, versao }) =>
      this.salaDe(token).acao(token, versao, (assento) => ({ tipo: 'jogar', assento, posicao, encoberta })),
    );
    on('jogo:truco', ({ versao }) => this.salaDe(token).acao(token, versao, (assento) => ({ tipo: 'truco', assento })));
    on('jogo:responder', ({ resposta, versao }) =>
      this.salaDe(token).acao(token, versao, (assento) => ({ tipo: 'responder', assento, resposta })),
    );
    on('jogo:onze', ({ decisao, versao }) =>
      this.salaDe(token).acao(token, versao, (assento) => ({ tipo: 'onze', assento, decisao })),
    );

    on('chat:enviar', ({ texto }) => {
      const lim = this.limitesChat.get(token) ?? new Limite(LIMITES.chatPorJanela, LIMITES.chatJanelaMs);
      this.limitesChat.set(token, lim);
      if (!lim.permitir()) throw new ErroSala('devagar', 'Mensagens demais; espere um pouco');
      this.salaDe(token).falar(token, texto);
    });
    on('reacao:enviar', ({ reacao }) => {
      const lim = this.limitesChat.get(token) ?? new Limite(LIMITES.chatPorJanela, LIMITES.chatJanelaMs);
      this.limitesChat.set(token, lim);
      if (!lim.permitir()) throw new ErroSala('devagar', 'Reações demais; espere um pouco');
      this.salaDe(token).reagir(token, reacao);
    });
    on('sinal:enviar', ({ sinal }) => this.salaDe(token).sinalizar(token, sinal));

    socket.on('disconnect', () => {
      if (this.socketDoToken.get(token) === socket) this.socketDoToken.delete(token);
      const codigo = this.salaDoToken.get(token);
      if (codigo) this.salas.get(codigo)?.desconectar(token, socket);
    });
  }

  /** Servidor reiniciando: avisa todo mundo. */
  encerrar() {
    for (const s of this.salas.values()) {
      s.encerrar('reinicio');
      s.destruir();
    }
  }
}
