import {
  type Acao,
  type EstadoPartida,
  type Evento,
  ErroJogo,
  aplicar,
  assentosDoTime,
  criarBaralho,
  criarPartida,
  decidirBot,
  embaralhar,
  posicaoMaisFraca,
  proximaMao,
  quemDecide,
  timeDe,
} from '@truco/engine';
import {
  type AssentoPublico,
  type ConfigSala,
  type EstadoJogoMsg,
  type EstadoSala,
  type EstadoSalaMsg,
  type EventosServidor,
  type MensagemChat,
  type Perfil,
  type ReacaoId,
  type ResumoSala,
  type SinalId,
  eventosPara,
  visaoDe,
} from '@truco/shared';
import { LIMITES, type Tempos } from './config';

export class ErroSala extends Error {
  constructor(
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** O mínimo de um socket que a sala usa (facilita testes). */
export interface Conexao {
  id: string;
  emit<E extends keyof EventosServidor>(evento: E, dados: EventosServidor[E]): unknown;
}

interface Membro {
  token: string;
  id: string;
  apelido: string;
  avatar: Perfil['avatar'];
  entrouEm: number;
  conexoes: Set<Conexao>;
  timer: ReturnType<typeof setTimeout> | null;
}

interface Assento {
  token: string | null;
  /** Um bot está jogando nesta cadeira (posto no lobby ou no lugar de quem caiu/saiu). */
  bot: boolean;
  /** Bot posto pelo criador no lobby: continua entre partidas até alguém sentar no lugar. */
  fixo: boolean;
  nomeBot: string | null;
}

const NOMES_BOT = ['Tonhão', 'Dona Neide', 'Seu Lindolfo', 'Cidinha', 'Juvenal', 'Marlene', 'Seu Bené', 'Zuleica'];

export interface DepsSala {
  tempos: Tempos;
  aleatorio: () => number;
  novoId: () => string;
  /** Lista pública mudou (ocupação, estado, nome...). */
  aoMudar: () => void;
  /** Sala deve ser apagada. */
  aoEsvaziar: (codigo: string) => void;
  /** O token deixou a sala (saiu ou foi expulso). */
  aoDesvincular: (token: string) => void;
  log: (evento: string, dados?: Record<string, unknown>) => void;
}

const JOGADORES = { '1x1': 2, '2x2': 4, '3x3': 6 } as const;

const falha = (codigo: string, mensagem: string): never => {
  throw new ErroSala(codigo, mensagem);
};

export class Sala {
  readonly criadaEm = Date.now();
  config: ConfigSala;
  estado: EstadoSala = 'lobby';
  private membros = new Map<string, Membro>();
  private assentos: Assento[];
  private criador: string;
  private banidos = new Set<string>();
  private pedidos = new Map<string, { id: string; token: string; assento: number }>();
  private chat: MensagemChat[] = [];

  private jogo: EstadoPartida | null = null;
  private versao = 0;
  private graca = 0;
  private prazo: { assentos: number[]; fimEm: number; totalMs: number } | null = null;
  private prazoCongelado: { versao: number; restante: number } | null = null;
  /** Jogadores caídos durante a partida: assento → momento em que o bot assume. */
  private desconexoes = new Map<number, number>();
  private timersDesconexao = new Map<number, ReturnType<typeof setTimeout>>();
  private timerAcao: ReturnType<typeof setTimeout> | null = null;
  private timerBot: ReturnType<typeof setTimeout> | null = null;
  private timerMao: ReturnType<typeof setTimeout> | null = null;
  private timerVazia: ReturnType<typeof setTimeout> | null = null;
  private destruida = false;

  constructor(
    readonly codigo: string,
    config: ConfigSala,
    private deps: DepsSala,
  ) {
    this.config = config;
    this.assentos = this.novosAssentos(JOGADORES[config.formato]);
    this.criador = '';
  }

  // ---------- consultas ----------

  get jogadores() {
    return JOGADORES[this.config.formato];
  }

  temMembro(token: string) {
    return this.membros.has(token);
  }

  conectados() {
    return [...this.membros.values()].filter((m) => m.conexoes.size > 0).length;
  }

  resumo(): ResumoSala {
    return {
      codigo: this.codigo,
      nome: this.config.nome,
      formato: this.config.formato,
      baralho: this.config.baralho,
      ocupacao: this.assentos.filter((a) => a.token || a.fixo).length,
      capacidade: this.jogadores,
      estado: this.estado,
    };
  }

  private novosAssentos(n: number): Assento[] {
    return Array.from({ length: n }, () => ({ token: null, bot: false, fixo: false, nomeBot: null }));
  }

  private tirarBot(a: Assento) {
    a.bot = false;
    a.fixo = false;
    a.nomeBot = null;
  }

  private assentoDe(token: string): number | null {
    const i = this.assentos.findIndex((a) => a.token === token);
    return i < 0 ? null : i;
  }

  private conectado(token: string | null) {
    return !!token && (this.membros.get(token)?.conexoes.size ?? 0) > 0;
  }

  private membroPorId(id: string) {
    return [...this.membros.values()].find((m) => m.id === id) ?? falha('membro', 'Jogador não encontrado');
  }

  private exigirCriador(token: string) {
    if (token !== this.criador) falha('criador', 'Só o criador da sala pode fazer isso');
  }

  private exigirEstado(...estados: EstadoSala[]) {
    if (!estados.includes(this.estado)) falha('estado', 'Não é possível fazer isso agora');
  }

  // ---------- entrada e saída ----------

  entrar(token: string, perfil: Perfil, conexao: Conexao) {
    const existente = this.membros.get(token);
    if (existente) {
      this.reconectar(token, conexao);
      return;
    }
    if (this.banidos.has(token)) falha('expulso', 'Você foi expulso desta sala');
    if (this.membros.size >= LIMITES.membrosPorSala) falha('sala_cheia', 'A sala está lotada');
    const membro: Membro = {
      token,
      id: this.deps.novoId(),
      apelido: this.apelidoUnico(perfil.apelido),
      avatar: perfil.avatar,
      entrouEm: Date.now() + this.membros.size / 1000,
      conexoes: new Set([conexao]),
      timer: null,
    };
    this.membros.set(token, membro);
    if (!this.criador) this.criador = token;
    this.cancelarVazia();
    this.enviarTudoPara(membro, conexao);
    this.enviarSala();
    this.deps.aoMudar();
  }

  private apelidoUnico(apelido: string) {
    const usados = new Set([...this.membros.values()].map((m) => m.apelido.toLowerCase()));
    if (!usados.has(apelido.toLowerCase())) return apelido;
    for (let i = 2; ; i++) {
      const candidato = `${apelido.slice(0, 13)} ${i}`;
      if (!usados.has(candidato.toLowerCase())) return candidato;
    }
  }

  reconectar(token: string, conexao: Conexao) {
    const m = this.membros.get(token);
    if (!m) return;
    m.conexoes.add(conexao);
    if (m.timer) clearTimeout(m.timer);
    m.timer = null;
    this.cancelarVazia();
    const assento = this.assentoDe(token);
    if (assento !== null && this.estado === 'jogando') {
      if (this.desconexoes.has(assento)) {
        this.desconexoes.delete(assento);
        clearTimeout(this.timersDesconexao.get(assento));
        this.timersDesconexao.delete(assento);
        if (this.desconexoes.size === 0) this.retomar();
      } else if (this.assentos[assento].bot) {
        this.assentos[assento].bot = false;
        this.reagendar();
      }
    }
    this.enviarTudoPara(m, conexao);
    this.enviarSala();
    if (this.jogo) this.enviarJogo();
  }

  desconectar(token: string, conexao: Conexao) {
    const m = this.membros.get(token);
    if (!m || !m.conexoes.delete(conexao) || m.conexoes.size > 0) return;
    const assento = this.assentoDe(token);
    const T = this.deps.tempos;
    if (this.estado === 'jogando' && assento !== null && !this.assentos[assento].bot) {
      this.desconexoes.set(assento, Date.now() + T.reconexao);
      this.timersDesconexao.set(
        assento,
        setTimeout(() => this.botAssume(assento), T.reconexao),
      );
      this.congelar();
    }
    m.timer = setTimeout(() => {
      m.timer = null;
      if (m.conexoes.size > 0) return;
      const a = this.assentoDe(token);
      if (this.estado === 'lobby' && a !== null) this.assentos[a].token = null;
      if (this.criador === token) this.transferirCriador();
      this.enviarSala();
      this.deps.aoMudar();
    }, T.reconexao);
    this.verificarVazia();
    this.enviarSala();
    if (this.jogo) this.enviarJogo();
  }

  private botAssume(assento: number) {
    this.timersDesconexao.delete(assento);
    if (!this.desconexoes.delete(assento)) return;
    this.assentos[assento].bot = true;
    this.deps.log('bot_assumiu', { sala: this.codigo, assento });
    if (this.desconexoes.size === 0) this.retomar();
    else {
      this.enviarSala();
      this.enviarJogo();
    }
  }

  sair(token: string) {
    const m = this.membros.get(token);
    if (!m) return;
    if (m.timer) clearTimeout(m.timer);
    const assento = this.assentoDe(token);
    if (assento !== null) {
      const a = this.assentos[assento];
      a.token = null;
      if (this.estado !== 'lobby') {
        a.bot = true;
        if (this.desconexoes.delete(assento)) {
          clearTimeout(this.timersDesconexao.get(assento));
          this.timersDesconexao.delete(assento);
          if (this.desconexoes.size === 0) this.retomar();
        } else if (this.estado === 'jogando') this.reagendar();
      }
    }
    for (const [id, p] of this.pedidos) if (p.token === token) this.pedidos.delete(id);
    this.membros.delete(token);
    this.deps.aoDesvincular(token);
    if (this.criador === token) this.transferirCriador(true);
    this.verificarVazia();
    this.enviarSala();
    if (this.jogo) this.enviarJogo();
    this.deps.aoMudar();
  }

  private transferirCriador(qualquer = false) {
    const ordem = [...this.membros.values()]
      .filter((m) => m.token !== this.criador)
      .sort((a, b) => a.entrouEm - b.entrouEm);
    const novo = ordem.find((m) => m.conexoes.size > 0) ?? (qualquer ? ordem[0] : undefined);
    if (novo) this.criador = novo.token;
    else if (qualquer) this.criador = '';
  }

  private verificarVazia() {
    if (this.conectados() > 0 || this.timerVazia) return;
    this.timerVazia = setTimeout(() => this.deps.aoEsvaziar(this.codigo), this.deps.tempos.salaVazia);
  }

  private cancelarVazia() {
    if (this.timerVazia) clearTimeout(this.timerVazia);
    this.timerVazia = null;
  }

  destruir() {
    this.destruida = true;
    this.limparTimersJogo();
    this.cancelarVazia();
    for (const t of this.timersDesconexao.values()) clearTimeout(t);
    for (const m of this.membros.values()) if (m.timer) clearTimeout(m.timer);
  }

  /** Avisa todos (ex.: servidor reiniciando). */
  encerrar(motivo: EventosServidor['sala:encerrada']['motivo']) {
    for (const m of this.membros.values()) for (const c of m.conexoes) c.emit('sala:encerrada', { motivo });
  }

  // ---------- lobby ----------

  sentar(token: string, assento: number | null) {
    this.exigirEstado('lobby');
    if (!this.membros.has(token)) falha('membro', 'Você não está na sala');
    if (assento !== null) {
      if (assento >= this.jogadores) falha('assento', 'Cadeira inválida');
      const alvo = this.assentos[assento];
      if (alvo.token === token) return;
      if (alvo.token) falha('ocupada', 'Cadeira ocupada');
    }
    const atual = this.assentoDe(token);
    if (atual !== null) this.assentos[atual].token = null;
    if (assento !== null) {
      // Sentar na cadeira de um bot tira o bot.
      this.tirarBot(this.assentos[assento]);
      this.assentos[assento].token = token;
    }
    this.enviarSala();
    this.deps.aoMudar();
  }

  configurar(token: string, parcial: Partial<ConfigSala>) {
    this.exigirCriador(token);
    this.exigirEstado('lobby');
    const novo = { ...this.config, ...parcial };
    if (novo.formato !== this.config.formato) {
      const n = JOGADORES[novo.formato];
      const antigos = this.assentos;
      this.assentos = this.novosAssentos(n);
      antigos.slice(0, n).forEach((a, i) => (this.assentos[i] = a));
    }
    this.config = novo;
    this.enviarSala();
    this.deps.aoMudar();
  }

  mover(token: string, membroId: string, assento: number | null) {
    this.exigirCriador(token);
    this.exigirEstado('lobby');
    const alvo = this.membroPorId(membroId);
    const origem = this.assentoDe(alvo.token);
    if (assento === null) {
      if (origem !== null) this.assentos[origem].token = null;
    } else {
      if (assento >= this.jogadores) falha('assento', 'Cadeira inválida');
      if (origem === null) {
        // Da plateia para a mesa: quem estava ali (pessoa ou bot) sai da cadeira.
        this.tirarBot(this.assentos[assento]);
        this.assentos[assento].token = alvo.token;
      } else {
        // Troca as cadeiras inteiras: um bot trocado de lugar continua bot.
        [this.assentos[origem], this.assentos[assento]] = [this.assentos[assento], this.assentos[origem]];
      }
    }
    this.enviarSala();
    this.deps.aoMudar();
  }

  embaralhar(token: string) {
    this.exigirCriador(token);
    this.exigirEstado('lobby');
    this.assentos = embaralhar(this.assentos, this.deps.aleatorio);
    this.enviarSala();
  }

  /** Criador põe (ou tira) um bot numa cadeira do lobby. */
  definirBot(token: string, assento: number, bot: boolean) {
    this.exigirCriador(token);
    this.exigirEstado('lobby');
    const a = this.assentos[assento] ?? falha('assento', 'Cadeira inválida');
    if (bot) {
      if (a.fixo) return;
      if (a.token) falha('ocupada', 'Cadeira ocupada');
      const usados = new Set(this.assentos.map((x) => x.nomeBot));
      const livres = NOMES_BOT.filter((n) => !usados.has(n));
      a.bot = true;
      a.fixo = true;
      a.nomeBot = livres[Math.floor(this.deps.aleatorio() * livres.length)] ?? `Bot ${assento + 1}`;
    } else {
      if (!a.fixo) return;
      this.tirarBot(a);
    }
    this.enviarSala();
    this.deps.aoMudar();
  }

  expulsar(token: string, membroId: string) {
    this.exigirCriador(token);
    const alvo = this.membroPorId(membroId);
    if (alvo.token === token) falha('membro', 'Você não pode se expulsar');
    this.banidos.add(alvo.token);
    for (const c of alvo.conexoes) c.emit('sala:encerrada', { motivo: 'expulso' });
    this.deps.log('expulso', { sala: this.codigo });
    this.sair(alvo.token);
  }

  // ---------- partida ----------

  iniciar(token: string) {
    this.exigirCriador(token);
    this.exigirEstado('lobby');
    this.exigirMesaCompleta();
    this.novaPartida();
  }

  revanche(token: string) {
    this.exigirCriador(token);
    this.exigirEstado('fim');
    this.exigirMesaCompleta();
    this.novaPartida();
  }

  private exigirMesaCompleta() {
    if (this.assentos.some((a) => !a.fixo && (!a.token || !this.conectado(a.token)))) {
      falha('mesa_incompleta', 'Todas as cadeiras precisam de um jogador conectado ou de um bot');
    }
    if (this.assentos.every((a) => a.fixo)) falha('mesa_incompleta', 'Precisa de pelo menos uma pessoa na mesa');
  }

  voltarAoLobby(token: string) {
    this.exigirCriador(token);
    this.exigirEstado('fim', 'jogando');
    this.limparTimersJogo();
    for (const t of this.timersDesconexao.values()) clearTimeout(t);
    this.timersDesconexao.clear();
    this.desconexoes.clear();
    this.pedidos.clear();
    this.jogo = null;
    this.prazo = null;
    this.estado = 'lobby';
    // Bots do lobby ficam; os que só cobriam quem caiu ou saiu deixam a cadeira.
    for (const a of this.assentos) if (!a.fixo) this.tirarBot(a);
    this.deps.log('lobby', { sala: this.codigo });
    this.enviarSala();
    for (const m of this.membros.values()) for (const c of m.conexoes) c.emit('jogo:estado', null);
    this.deps.aoMudar();
  }

  private novaPartida() {
    const n = this.jogadores;
    for (const a of this.assentos) if (!a.fixo) this.tirarBot(a);
    this.pedidos.clear();
    const pe = Math.floor(this.deps.aleatorio() * n);
    this.jogo = criarPartida({ jogadores: n, baralho: this.config.baralho }, pe, this.baralhoNovo());
    this.estado = 'jogando';
    this.deps.log('partida_iniciada', { sala: this.codigo, formato: this.config.formato });
    this.avancar([{ tipo: 'distribuiu', numero: 1, pe, especial: this.jogo.mao.especial }]);
    this.enviarSala();
    this.deps.aoMudar();
  }

  private baralhoNovo() {
    return embaralhar(criarBaralho(this.config.baralho), this.deps.aleatorio);
  }

  /** Ação de um humano. */
  acao(token: string, versao: number, montar: (assento: number) => Acao) {
    this.exigirEstado('jogando');
    if (!this.jogo) falha('estado', 'Sem partida');
    const assento = this.assentoDe(token);
    if (assento === null || this.assentos[assento].bot) falha('espectador', 'Você não está jogando');
    if (this.desconexoes.size > 0) falha('pausado', 'O jogo está pausado');
    if (versao !== this.versao) falha('versao', 'A mesa mudou; tente de novo');
    this.executar([montar(assento!)]);
  }

  private executar(acoes: Acao[]) {
    let estado = this.jogo!;
    const eventos: Evento[] = [];
    try {
      for (const a of acoes) {
        const r = aplicar(estado, a);
        estado = r.estado;
        eventos.push(...r.eventos);
      }
    } catch (e) {
      if (e instanceof ErroJogo) falha(e.codigo, e.message);
      throw e;
    }
    this.jogo = estado;
    this.avancar(eventos);
  }

  private avancar(eventos: Evento[]) {
    this.versao++;
    const tipos = new Set(eventos.map((e) => e.tipo));
    const G = this.deps.tempos.graca;
    this.graca = tipos.has('distribuiu') ? G.distribuiu : tipos.has('rodada') ? G.rodada : G.padrao;
    this.agendar();
    this.enviarJogo(eventos);
    if (this.estado === 'fim') {
      this.enviarSala();
      this.deps.aoMudar();
    }
  }

  private limparTimersJogo() {
    for (const t of [this.timerAcao, this.timerBot, this.timerMao]) if (t) clearTimeout(t);
    this.timerAcao = this.timerBot = this.timerMao = null;
  }

  private congelar() {
    if (this.prazo) this.prazoCongelado = { versao: this.versao, restante: Math.max(0, this.prazo.fimEm - Date.now()) };
    this.prazo = null;
    this.limparTimersJogo();
  }

  private retomar() {
    this.agendar();
    this.enviarSala();
    this.enviarJogo();
  }

  /** Recalcula timers mantendo o prazo que já corria. */
  private reagendar() {
    if (this.estado !== 'jogando' || this.desconexoes.size > 0) return;
    this.congelar();
    this.agendar();
  }

  private humanoNoTime(assento: number) {
    return assentosDoTime(this.jogadores, timeDe(assento)).some((a) => !this.assentos[a].bot);
  }

  /** Próxima ação de bot, se houver. */
  private acaoDeBot(): Acao | null {
    const j = this.jogo!;
    for (const a of quemDecide(j)) {
      if (!this.assentos[a].bot) continue;
      if (j.fase === 'mao_de_onze' && this.humanoNoTime(a)) return { tipo: 'onze', assento: a, decisao: 'abster' };
      if (j.fase === 'aguardando_truco' && this.humanoNoTime(a)) continue;
      const acao = decidirBot(j, a);
      if (acao) return acao;
    }
    return null;
  }

  private agendar() {
    this.limparTimersJogo();
    const j = this.jogo;
    if (!j || this.estado !== 'jogando' || this.destruida) return;
    if (this.desconexoes.size > 0) return;
    const T = this.deps.tempos;

    if (j.fase === 'fim_da_partida') {
      this.estado = 'fim';
      this.prazo = null;
      this.deps.log('partida_encerrada', { sala: this.codigo });
      return;
    }
    if (j.fase === 'fim_da_mao') {
      this.prazo = null;
      this.timerMao = setTimeout(() => {
        if (!this.jogo || this.jogo.fase !== 'fim_da_mao' || this.desconexoes.size > 0) return;
        const r = proximaMao(this.jogo, this.baralhoNovo());
        this.jogo = r.estado;
        this.avancar(r.eventos);
      }, T.fimMao);
      return;
    }

    if (this.acaoDeBot()) {
      this.timerBot = setTimeout(() => {
        this.timerBot = null;
        const a = this.acaoDeBot();
        if (a) this.executar([a]);
      }, T.bot + this.graca);
    }

    const humanos = quemDecide(j).filter((a) => !this.assentos[a].bot);
    if (this.config.tempo && humanos.length > 0) {
      const total = j.fase === 'jogando' ? T.jogada : T.resposta;
      const congelado = this.prazoCongelado?.versao === this.versao ? this.prazoCongelado.restante : null;
      const restante = congelado ?? total + this.graca;
      this.prazo = { assentos: humanos, fimEm: Date.now() + restante, totalMs: total };
      this.timerAcao = setTimeout(() => this.estourou(), restante);
    } else {
      this.prazo = null;
    }
    this.prazoCongelado = null;
  }

  private estourou() {
    this.timerAcao = null;
    const j = this.jogo;
    if (!j || this.desconexoes.size > 0) return;
    const humanos = quemDecide(j).filter((a) => !this.assentos[a].bot);
    if (humanos.length === 0) return;
    this.deps.log('tempo_esgotado', { sala: this.codigo, fase: j.fase });
    if (j.fase === 'jogando') {
      this.executar([{ tipo: 'jogar', assento: j.mao.vez, posicao: posicaoMaisFraca(j, j.mao.vez) }]);
    } else if (j.fase === 'aguardando_truco') {
      this.executar([{ tipo: 'responder', assento: humanos[0], resposta: 'correr' }]);
    } else if (j.fase === 'mao_de_onze') {
      this.executar(humanos.map((a) => ({ tipo: 'onze', assento: a, decisao: 'correr' }) as Acao));
    }
  }

  // ---------- cadeiras durante a partida ----------

  pedirCadeira(token: string, assento: number) {
    this.exigirEstado('jogando');
    if (this.assentoDe(token) !== null) falha('sentado', 'Você já está jogando');
    const a = this.assentos[assento];
    if (!a || !a.bot) falha('assento', 'Só dá para pedir uma cadeira ocupada por bot');
    for (const p of this.pedidos.values()) if (p.token === token) this.pedidos.delete(p.id);
    const id = this.deps.novoId();
    this.pedidos.set(id, { id, token, assento });
    this.enviarSala();
  }

  decidirCadeira(token: string, pedidoId: string, aprovar: boolean) {
    this.exigirCriador(token);
    const p = this.pedidos.get(pedidoId) ?? falha('pedido', 'Pedido não encontrado');
    this.pedidos.delete(pedidoId);
    if (aprovar) {
      const a = this.assentos[p.assento];
      if (this.estado !== 'jogando' || !a.bot || !this.conectado(p.token) || this.assentoDe(p.token) !== null) {
        this.enviarSala();
        falha('pedido', 'O pedido não vale mais');
      }
      a.token = p.token;
      this.tirarBot(a);
      this.reagendar();
      this.enviarJogo();
    }
    this.enviarSala();
    this.deps.aoMudar();
  }

  // ---------- conversa ----------

  falar(token: string, texto: string) {
    const m = this.membros.get(token) ?? falha('membro', 'Você não está na sala');
    const msg: MensagemChat = { id: this.deps.novoId(), membroId: m.id, apelido: m.apelido, texto, em: Date.now() };
    this.chat.push(msg);
    if (this.chat.length > LIMITES.historicoChat) this.chat.shift();
    this.paraTodos('chat:mensagem', msg);
  }

  reagir(token: string, reacao: ReacaoId) {
    const m = this.membros.get(token) ?? falha('membro', 'Você não está na sala');
    this.paraTodos('reacao', { membroId: m.id, reacao });
  }

  sinalizar(token: string, sinal: SinalId) {
    this.exigirEstado('jogando');
    const m = this.membros.get(token) ?? falha('membro', 'Você não está na sala');
    const assento = this.assentoDe(token);
    if (assento === null || this.jogadores === 2) falha('sinal', 'Sinais só valem para quem tem parceiro');
    if (this.jogo?.mao.especial === 'ferro') falha('sinal', 'Sem sinais na mão de ferro');
    for (const a of assentosDoTime(this.jogadores, timeDe(assento!))) {
      const t = this.assentos[a].token;
      const membro = t ? this.membros.get(t) : undefined;
      if (membro && !this.assentos[a].bot) for (const c of membro.conexoes) c.emit('sinal', { membroId: m.id, sinal });
    }
  }

  // ---------- envio ----------

  private paraTodos<E extends keyof EventosServidor>(evento: E, dados: EventosServidor[E]) {
    for (const m of this.membros.values()) for (const c of m.conexoes) c.emit(evento, dados);
  }

  private estadoSalaPara(m: Membro): EstadoSalaMsg {
    const idDe = (t: string | null) => (t ? (this.membros.get(t)?.id ?? null) : null);
    const agora = Date.now();
    return {
      codigo: this.codigo,
      config: this.config,
      estado: this.estado,
      criadorId: idDe(this.criador) ?? '',
      euId: m.id,
      membros: [...this.membros.values()]
        .sort((a, b) => a.entrouEm - b.entrouEm)
        .map((x) => ({
          id: x.id,
          apelido: x.apelido,
          avatar: x.avatar,
          conectado: x.conexoes.size > 0,
          assento: this.assentoDe(x.token),
        })),
      assentos: this.assentos.map((a): AssentoPublico => ({ membroId: idDe(a.token), bot: a.bot, nomeBot: a.nomeBot })),
      pedidosCadeira:
        m.token === this.criador
          ? [...this.pedidos.values()].map((p) => ({ id: p.id, membroId: idDe(p.token) ?? '', assento: p.assento }))
          : [],
      pausa: [...this.desconexoes].map(([assento, fim]) => ({ assento, restanteMs: Math.max(0, fim - agora) })),
    };
  }

  private enviarSala() {
    for (const m of this.membros.values()) {
      const msg = this.estadoSalaPara(m);
      for (const c of m.conexoes) c.emit('sala:estado', msg);
    }
  }

  private assentoVisivel(m: Membro): number | null {
    return this.assentoDe(m.token);
  }

  private estadoJogoPara(m: Membro): EstadoJogoMsg | null {
    if (!this.jogo) return null;
    return {
      versao: this.versao,
      visao: visaoDe(this.jogo, this.assentoVisivel(m)),
      prazo: this.prazo
        ? { assentos: this.prazo.assentos, restanteMs: Math.max(0, this.prazo.fimEm - Date.now()), totalMs: this.prazo.totalMs }
        : null,
      pausado: this.desconexoes.size > 0,
    };
  }

  private enviarJogo(eventos?: Evento[]) {
    for (const m of this.membros.values()) {
      if (m.conexoes.size === 0) continue;
      const estado = this.estadoJogoPara(m);
      const assento = this.assentoVisivel(m);
      for (const c of m.conexoes) {
        if (eventos?.length) c.emit('jogo:eventos', { versao: this.versao, eventos: eventosPara(eventos, assento) });
        c.emit('jogo:estado', estado);
      }
    }
  }

  private enviarTudoPara(m: Membro, c: Conexao) {
    c.emit('sala:estado', this.estadoSalaPara(m));
    c.emit('sala:historico', this.chat);
    c.emit('jogo:estado', this.estadoJogoPara(m));
  }
}
