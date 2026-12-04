import {
  type Acao,
  type Carta,
  type EstadoPartida,
  type Jogadores,
  type Naipe,
  type TipoBaralho,
  type Valor,
  aplicar,
  criarBaralho,
  criarPartida,
  mesmaCarta,
} from '../src';

const NAIPE: Record<string, Naipe> = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };

/** "3p" = 3 de paus; "Qo" = dama de ouros. */
export function c(txt: string): Carta {
  return { valor: txt.slice(0, -1) as Valor, naipe: NAIPE[txt.slice(-1)] };
}

/** Baralho com as mãos (por assento) e a vira definidas; o resto em ordem. */
export function baralho(maos: string[][], vira: string, tipo: TipoBaralho = 'sujo'): Carta[] {
  const fixas = [...maos.flat().map(c), c(vira)];
  const resto = criarBaralho(tipo).filter((x) => !fixas.some((f) => mesmaCarta(f, x)));
  return [...fixas, ...resto];
}

/** Partida com o pé no último assento, para o assento 0 ser o "mão". */
export function partida(maos: string[][], vira: string, tipo: TipoBaralho = 'sujo'): EstadoPartida {
  const n = maos.length as Jogadores;
  return criarPartida({ jogadores: n, baralho: tipo }, n - 1, baralho(maos, vira, tipo));
}

export function aplicarTodas(s: EstadoPartida, acoes: Acao[]) {
  let e = s;
  const eventos = [];
  for (const a of acoes) {
    const r = aplicar(e, a);
    e = r.estado;
    eventos.push(...r.eventos);
  }
  return { estado: e, eventos };
}

/** Joga a carta `txt` do assento. */
export function jogar(s: EstadoPartida, assento: number, txt: string, encoberta = false): Acao {
  const posicao = s.mao.cartas[assento].findIndex((x) => x && mesmaCarta(x, c(txt)));
  if (posicao < 0) throw new Error(`assento ${assento} não tem ${txt}`);
  return { tipo: 'jogar', assento, posicao, encoberta };
}

/** Joga em sequência; cada item é [assento, carta]. */
export function jogarSeq(s: EstadoPartida, seq: [number, string, boolean?][]) {
  let e = s;
  for (const [a, txt, enc] of seq) e = aplicar(e, jogar(e, a, txt, enc)).estado;
  return e;
}
