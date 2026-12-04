import { type Carta, type TipoBaralho, type Valor, forca, manilhaDe } from './cartas';

export type Time = 0 | 1;
export type Jogadores = 2 | 4 | 6;
export type ValorMao = 1 | 3 | 6 | 9 | 12;
export type Fase = 'mao_de_onze' | 'jogando' | 'aguardando_truco' | 'fim_da_mao' | 'fim_da_partida';
export type Especial = 'normal' | 'onze' | 'ferro';
export type VotoOnze = 'jogar' | 'correr' | 'abster';

export const PONTOS_VITORIA = 12;
export const ESCADA: Record<ValorMao, ValorMao | null> = { 1: 3, 3: 6, 6: 9, 9: 12, 12: null };

export interface ConfigPartida {
  jogadores: Jogadores;
  baralho: TipoBaralho;
}

export interface Jogada {
  assento: number;
  carta: Carta;
  encoberta: boolean;
}

export interface Rodada {
  jogadas: Jogada[];
  /** Quem começou a rodada. */
  iniciou: number;
  resultado: Time | 'empate' | null;
  /** Assento que jogou a carta vencedora (ou a primeira das empatadas). */
  destaque: number | null;
}

export interface PedidoTruco {
  pediu: Time;
  assento: number;
  /** Valor proposto. */
  valor: ValorMao;
}

export interface ResultadoMao {
  vencedor: Time | null;
  pontos: number;
  motivo: 'rodadas' | 'correu' | 'onze_correu' | 'empate';
}

export interface Mao {
  numero: number;
  pe: number;
  vira: Carta;
  manilha: Valor;
  /** Cartas por assento, em 3 posições; null = já jogada. */
  cartas: (Carta | null)[][];
  valor: ValorMao;
  /** Time que fez o último pedido aceito (não pode aumentar de novo). */
  ultimoAumento: Time | null;
  pedido: PedidoTruco | null;
  rodadas: Rodada[];
  vez: number;
  especial: Especial;
  timeOnze: Time | null;
  votosOnze: Record<number, VotoOnze>;
  resultado: ResultadoMao | null;
}

export interface EstadoPartida {
  config: ConfigPartida;
  placar: [number, number];
  fase: Fase;
  mao: Mao;
  vencedor: Time | null;
}

export type Acao =
  | { tipo: 'jogar'; assento: number; posicao: number; encoberta?: boolean }
  | { tipo: 'truco'; assento: number }
  | { tipo: 'responder'; assento: number; resposta: 'aceitar' | 'correr' | 'aumentar' }
  | { tipo: 'onze'; assento: number; decisao: VotoOnze };

export type Evento =
  | { tipo: 'distribuiu'; numero: number; pe: number; especial: Especial }
  | { tipo: 'jogou'; assento: number; posicao: number; carta: Carta; encoberta: boolean }
  | { tipo: 'rodada'; indice: number; resultado: Time | 'empate'; destaque: number }
  | { tipo: 'pediu'; assento: number; time: Time; valor: ValorMao }
  | { tipo: 'aceitou'; assento: number; valor: ValorMao }
  | { tipo: 'aumentou'; assento: number; valor: ValorMao }
  | { tipo: 'correu'; assento: number; time: Time }
  | { tipo: 'votou_onze'; assento: number }
  | { tipo: 'onze'; time: Time; decisao: 'jogar' | 'correr' }
  | { tipo: 'fim_mao'; resultado: ResultadoMao; placar: [number, number] }
  | { tipo: 'fim_partida'; vencedor: Time };

export class ErroJogo extends Error {
  constructor(
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** Estado é JSON puro: cópia profunda simples. */
export const clonar = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export const timeDe = (assento: number): Time => (assento % 2) as Time;
export const outro = (t: Time): Time => (t === 0 ? 1 : 0);

export function assentosDoTime(jogadores: number, time: Time): number[] {
  const r: number[] = [];
  for (let i = 0; i < jogadores; i++) if (timeDe(i) === time) r.push(i);
  return r;
}

/** Ordem de jogo de uma mão a partir do "mão" (quem está depois do pé). */
export function ordemDaMao(jogadores: number, pe: number): number[] {
  return Array.from({ length: jogadores }, (_, i) => (pe + 1 + i) % jogadores);
}

function cartasNecessarias(c: ConfigPartida) {
  return c.jogadores * 3 + 1;
}

function novaMao(config: ConfigPartida, placar: [number, number], numero: number, pe: number, baralho: Carta[]): Mao {
  if (baralho.length < cartasNecessarias(config)) {
    throw new ErroJogo('baralho_curto', 'Baralho sem cartas suficientes');
  }
  const n = config.jogadores;
  const cartas: (Carta | null)[][] = [];
  for (let i = 0; i < n; i++) cartas.push(baralho.slice(i * 3, i * 3 + 3).map((c) => ({ ...c })));
  const vira = { ...baralho[n * 3] };
  const onze = [placar[0] === 11, placar[1] === 11];
  const especial: Especial = onze[0] && onze[1] ? 'ferro' : onze[0] || onze[1] ? 'onze' : 'normal';
  const vez = (pe + 1) % n;
  return {
    numero,
    pe,
    vira,
    manilha: manilhaDe(vira, config.baralho),
    cartas,
    valor: 1,
    ultimoAumento: null,
    pedido: null,
    rodadas: [{ jogadas: [], iniciou: vez, resultado: null, destaque: null }],
    vez,
    especial,
    timeOnze: especial === 'onze' ? (onze[0] ? 0 : 1) : null,
    votosOnze: {},
    resultado: null,
  };
}

function faseInicial(m: Mao): Fase {
  return m.especial === 'onze' ? 'mao_de_onze' : 'jogando';
}

export function criarPartida(config: ConfigPartida, peInicial: number, baralho: Carta[]): EstadoPartida {
  const placar: [number, number] = [0, 0];
  const mao = novaMao(config, placar, 1, peInicial % config.jogadores, baralho);
  return { config, placar, fase: faseInicial(mao), mao, vencedor: null };
}

/** Inicia a próxima mão; o pé passa ao próximo assento. */
export function proximaMao(estado: EstadoPartida, baralho: Carta[]): { estado: EstadoPartida; eventos: Evento[] } {
  if (estado.fase !== 'fim_da_mao') throw new ErroJogo('fase', 'A mão ainda não terminou');
  const s = clonar(estado);
  s.mao = novaMao(s.config, s.placar, s.mao.numero + 1, (s.mao.pe + 1) % s.config.jogadores, baralho);
  s.fase = faseInicial(s.mao);
  return { estado: s, eventos: [{ tipo: 'distribuiu', numero: s.mao.numero, pe: s.mao.pe, especial: s.mao.especial }] };
}

export function rodadaAtual(m: Mao): Rodada {
  return m.rodadas[m.rodadas.length - 1];
}

/** Decide o vencedor da mão pelos resultados das rodadas. undefined = continua; null = ninguém pontua. */
export function vencedorDaMao(r: (Time | 'empate')[]): Time | null | undefined {
  const [r1, r2, r3] = r;
  if (r.length < 2) return undefined;
  if (r.length === 2) {
    if (r1 === 'empate') return r2 === 'empate' ? undefined : r2;
    if (r2 === 'empate' || r2 === r1) return r1;
    return undefined;
  }
  if (r1 === 'empate' && r2 === 'empate') return r3 === 'empate' ? null : r3;
  if (r3 === 'empate') return r1 === 'empate' ? (r2 as Time) : r1;
  return r3;
}

export function forcaJogada(j: Jogada, manilha: Valor): number {
  return j.encoberta ? -1 : forca(j.carta, manilha);
}

function resolverRodada(rodada: Rodada, manilha: Valor) {
  const forcas = rodada.jogadas.map((j) => forcaJogada(j, manilha));
  const max = Math.max(...forcas);
  const topo = rodada.jogadas.filter((_, i) => forcas[i] === max);
  const times = new Set(topo.map((j) => timeDe(j.assento)));
  rodada.resultado = times.size > 1 ? 'empate' : timeDe(topo[0].assento);
  rodada.destaque = topo[0].assento;
}

function finalizarMao(s: EstadoPartida, vencedor: Time | null, pontos: number, motivo: ResultadoMao['motivo'], ev: Evento[]) {
  const pts = vencedor === null ? 0 : pontos;
  if (vencedor !== null) s.placar[vencedor] = Math.min(PONTOS_VITORIA, s.placar[vencedor] + pts);
  s.mao.resultado = { vencedor, pontos: pts, motivo };
  s.mao.pedido = null;
  s.fase = 'fim_da_mao';
  ev.push({ tipo: 'fim_mao', resultado: s.mao.resultado, placar: [...s.placar] as [number, number] });
  if (vencedor !== null && s.placar[vencedor] >= PONTOS_VITORIA) {
    s.fase = 'fim_da_partida';
    s.vencedor = vencedor;
    ev.push({ tipo: 'fim_partida', vencedor });
  }
}

export function podePedirTruco(s: EstadoPartida, assento: number): boolean {
  const m = s.mao;
  return (
    s.fase === 'jogando' &&
    m.vez === assento &&
    m.especial === 'normal' &&
    m.pedido === null &&
    ESCADA[m.valor] !== null &&
    m.ultimoAumento !== timeDe(assento)
  );
}

export function podeEncobrir(s: EstadoPartida): boolean {
  return s.mao.especial !== 'ferro' && s.mao.rodadas.length >= 2;
}

function exigir(cond: unknown, codigo: string, msg: string): asserts cond {
  if (!cond) throw new ErroJogo(codigo, msg);
}

export function aplicar(estado: EstadoPartida, acao: Acao): { estado: EstadoPartida; eventos: Evento[] } {
  const s = clonar(estado);
  const m = s.mao;
  const ev: Evento[] = [];
  const n = s.config.jogadores;
  exigir(Number.isInteger(acao.assento) && acao.assento >= 0 && acao.assento < n, 'assento', 'Assento inválido');
  const meuTime = timeDe(acao.assento);

  switch (acao.tipo) {
    case 'jogar': {
      exigir(s.fase === 'jogando', 'fase', 'Não é hora de jogar carta');
      exigir(m.vez === acao.assento, 'vez', 'Não é a sua vez');
      const carta = m.cartas[acao.assento][acao.posicao];
      exigir(carta, 'carta', 'Carta inválida');
      const encoberta = !!acao.encoberta;
      exigir(!encoberta || podeEncobrir(s), 'encoberta', 'Carta encoberta só a partir da 2ª rodada');
      m.cartas[acao.assento][acao.posicao] = null;
      const rodada = rodadaAtual(m);
      rodada.jogadas.push({ assento: acao.assento, carta, encoberta });
      ev.push({ tipo: 'jogou', assento: acao.assento, posicao: acao.posicao, carta, encoberta });
      if (rodada.jogadas.length < n) {
        m.vez = (acao.assento + 1) % n;
        break;
      }
      resolverRodada(rodada, m.manilha);
      ev.push({ tipo: 'rodada', indice: m.rodadas.length - 1, resultado: rodada.resultado!, destaque: rodada.destaque! });
      const vencedor = vencedorDaMao(m.rodadas.map((r) => r.resultado!));
      if (vencedor === undefined) {
        m.rodadas.push({ jogadas: [], iniciou: rodada.destaque!, resultado: null, destaque: null });
        m.vez = rodada.destaque!;
      } else {
        finalizarMao(s, vencedor, m.valor, vencedor === null ? 'empate' : 'rodadas', ev);
      }
      break;
    }

    case 'truco': {
      exigir(m.especial === 'normal', 'truco_proibido', 'Não se pede truco nesta mão');
      exigir(podePedirTruco(s, acao.assento), 'truco', 'Não é possível pedir truco agora');
      const valor = ESCADA[m.valor]!;
      m.pedido = { pediu: meuTime, assento: acao.assento, valor };
      s.fase = 'aguardando_truco';
      ev.push({ tipo: 'pediu', assento: acao.assento, time: meuTime, valor });
      break;
    }

    case 'responder': {
      exigir(s.fase === 'aguardando_truco' && m.pedido, 'fase', 'Não há pedido de truco');
      exigir(meuTime !== m.pedido.pediu, 'time', 'O pedido não é para o seu time');
      const pedido = m.pedido;
      if (acao.resposta === 'aceitar') {
        m.valor = pedido.valor;
        m.ultimoAumento = pedido.pediu;
        m.pedido = null;
        s.fase = 'jogando';
        ev.push({ tipo: 'aceitou', assento: acao.assento, valor: m.valor });
      } else if (acao.resposta === 'correr') {
        ev.push({ tipo: 'correu', assento: acao.assento, time: meuTime });
        finalizarMao(s, pedido.pediu, m.valor, 'correu', ev);
      } else {
        const proximo = ESCADA[pedido.valor];
        exigir(proximo !== null, 'aumentar', 'Não dá para aumentar além de 12');
        m.valor = pedido.valor;
        m.ultimoAumento = pedido.pediu;
        m.pedido = { pediu: meuTime, assento: acao.assento, valor: proximo };
        ev.push({ tipo: 'aumentou', assento: acao.assento, valor: proximo });
      }
      break;
    }

    case 'onze': {
      exigir(s.fase === 'mao_de_onze', 'fase', 'Não é hora de decidir a mão de onze');
      exigir(meuTime === m.timeOnze, 'time', 'A decisão é do outro time');
      exigir(m.votosOnze[acao.assento] === undefined, 'votou', 'Voto já registrado');
      m.votosOnze[acao.assento] = acao.decisao;
      ev.push({ tipo: 'votou_onze', assento: acao.assento });
      const time = assentosDoTime(n, m.timeOnze!);
      if (time.some((a) => m.votosOnze[a] === undefined)) break;
      const decisao = decidirOnze(m, n);
      ev.push({ tipo: 'onze', time: m.timeOnze!, decisao });
      if (decisao === 'jogar') {
        m.valor = 3;
        s.fase = 'jogando';
      } else {
        finalizarMao(s, outro(m.timeOnze!), 1, 'onze_correu', ev);
      }
      break;
    }
  }
  return { estado: s, eventos: ev };
}

/** Maioria; empate decidido por quem joga primeiro (entre os que votaram). Todos abstendo = correr. */
function decidirOnze(m: Mao, n: number): 'jogar' | 'correr' {
  const ordem = ordemDaMao(n, m.pe).filter((a) => timeDe(a) === m.timeOnze);
  let jogar = 0;
  let correr = 0;
  for (const a of ordem) {
    if (m.votosOnze[a] === 'jogar') jogar++;
    if (m.votosOnze[a] === 'correr') correr++;
  }
  if (jogar !== correr) return jogar > correr ? 'jogar' : 'correr';
  const primeiro = ordem.find((a) => m.votosOnze[a] !== 'abster');
  return primeiro !== undefined && m.votosOnze[primeiro] === 'jogar' ? 'jogar' : 'correr';
}

/** Assentos que podem (ou precisam) agir agora. */
export function quemDecide(s: EstadoPartida): number[] {
  const m = s.mao;
  const n = s.config.jogadores;
  switch (s.fase) {
    case 'jogando':
      return [m.vez];
    case 'aguardando_truco':
      return assentosDoTime(n, outro(m.pedido!.pediu));
    case 'mao_de_onze':
      return assentosDoTime(n, m.timeOnze!).filter((a) => m.votosOnze[a] === undefined);
    default:
      return [];
  }
}

/** Posição da carta mais fraca na mão do assento (ou a primeira, na mão de ferro). */
export function posicaoMaisFraca(s: EstadoPartida, assento: number): number {
  const cartas = s.mao.cartas[assento];
  let melhor = -1;
  for (let i = 0; i < cartas.length; i++) {
    const c = cartas[i];
    if (!c) continue;
    if (melhor < 0) melhor = i;
    else if (s.mao.especial !== 'ferro' && forca(c, s.mao.manilha) < forca(cartas[melhor]!, s.mao.manilha)) melhor = i;
  }
  return melhor;
}

export interface AcoesDisponiveis {
  jogar: boolean;
  encobrir: boolean;
  truco: boolean;
  responder: boolean;
  aumentar: boolean;
  onze: boolean;
}

export function acoesDisponiveis(s: EstadoPartida, assento: number): AcoesDisponiveis {
  const m = s.mao;
  const meuTime = timeDe(assento);
  const jogar = s.fase === 'jogando' && m.vez === assento;
  const responder = s.fase === 'aguardando_truco' && !!m.pedido && m.pedido.pediu !== meuTime;
  return {
    jogar,
    encobrir: jogar && podeEncobrir(s),
    truco: podePedirTruco(s, assento),
    responder,
    aumentar: responder && ESCADA[m.pedido!.valor] !== null,
    onze: s.fase === 'mao_de_onze' && m.timeOnze === meuTime && m.votosOnze[assento] === undefined,
  };
}
