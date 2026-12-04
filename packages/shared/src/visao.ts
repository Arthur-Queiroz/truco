import {
  type AcoesDisponiveis,
  type Carta,
  type EstadoPartida,
  type Evento,
  acoesDisponiveis,
  assentosDoTime,
  timeDe,
} from '@truco/engine';

export interface JogadaVisivel {
  assento: number;
  /** null quando encoberta (exceto para quem jogou). */
  carta: Carta | null;
  encoberta: boolean;
}

export interface RodadaVisivel {
  jogadas: JogadaVisivel[];
  iniciou: number;
  resultado: 0 | 1 | 'empate' | null;
  destaque: number | null;
}

/** Posição na mão do jogador: null = já jogada; { carta: null } = existe mas é oculta (mão de ferro). */
export type PosicaoMao = { carta: Carta | null } | null;

export interface VisaoJogo {
  jogadores: number;
  baralho: EstadoPartida['config']['baralho'];
  placar: [number, number];
  fase: EstadoPartida['fase'];
  vencedor: 0 | 1 | null;
  /** Assento de quem vê (null = espectador). */
  eu: number | null;
  mao: {
    numero: number;
    pe: number;
    vira: Carta;
    manilha: EstadoPartida['mao']['manilha'];
    valor: number;
    ultimoAumento: 0 | 1 | null;
    pedido: EstadoPartida['mao']['pedido'];
    vez: number;
    especial: EstadoPartida['mao']['especial'];
    timeOnze: 0 | 1 | null;
    /** Quem já votou na mão de onze; a decisão só aparece para o próprio time. */
    votosOnze: { assento: number; decisao: 'jogar' | 'correr' | 'abster' | null }[];
    rodadas: RodadaVisivel[];
    qtdCartas: number[];
    minhasCartas: PosicaoMao[] | null;
    /** Cartas dos parceiros durante a decisão da mão de onze. */
    cartasParceiros: { assento: number; cartas: (Carta | null)[] }[];
    resultado: EstadoPartida['mao']['resultado'];
  };
  acoes: AcoesDisponiveis | null;
}

export function visaoDe(s: EstadoPartida, eu: number | null): VisaoJogo {
  const m = s.mao;
  const n = s.config.jogadores;
  const meuTime = eu === null ? null : timeDe(eu);
  const ferro = m.especial === 'ferro';

  const minhasCartas: PosicaoMao[] | null =
    eu === null ? null : m.cartas[eu].map((c) => (c ? { carta: ferro ? null : { ...c } } : null));

  const cartasParceiros =
    eu !== null && s.fase === 'mao_de_onze' && m.timeOnze === meuTime
      ? assentosDoTime(n, meuTime!)
          .filter((a) => a !== eu)
          .map((a) => ({ assento: a, cartas: m.cartas[a].map((c) => (c ? { ...c } : null)) }))
      : [];

  return {
    jogadores: n,
    baralho: s.config.baralho,
    placar: [...s.placar] as [number, number],
    fase: s.fase,
    vencedor: s.vencedor,
    eu,
    mao: {
      numero: m.numero,
      pe: m.pe,
      vira: { ...m.vira },
      manilha: m.manilha,
      valor: m.valor,
      ultimoAumento: m.ultimoAumento,
      pedido: m.pedido ? { ...m.pedido } : null,
      vez: m.vez,
      especial: m.especial,
      timeOnze: m.timeOnze,
      votosOnze: Object.entries(m.votosOnze).map(([a, d]) => ({
        assento: Number(a),
        decisao: meuTime !== null && meuTime === m.timeOnze ? d : null,
      })),
      rodadas: m.rodadas.map((r) => ({
        iniciou: r.iniciou,
        resultado: r.resultado,
        destaque: r.destaque,
        jogadas: r.jogadas.map((j) => ({
          assento: j.assento,
          encoberta: j.encoberta,
          carta: j.encoberta && j.assento !== eu ? null : { ...j.carta },
        })),
      })),
      qtdCartas: m.cartas.map((cs) => cs.filter(Boolean).length),
      minhasCartas,
      cartasParceiros,
      resultado: m.resultado ? { ...m.resultado } : null,
    },
    acoes: eu === null ? null : acoesDisponiveis(s, eu),
  };
}

/** Eventos como cada um pode ver: carta encoberta só para quem jogou. */
export type EventoVisivel =
  | Exclude<Evento, { tipo: 'jogou' }>
  | { tipo: 'jogou'; assento: number; posicao: number; carta: Carta | null; encoberta: boolean };

export function eventosPara(eventos: Evento[], eu: number | null): EventoVisivel[] {
  return eventos.map((e) => {
    if (e.tipo === 'jogou') {
      const oculta = e.encoberta && e.assento !== eu;
      return { ...e, carta: oculta ? null : { ...e.carta } };
    }
    return e;
  });
}
