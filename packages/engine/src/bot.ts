import { type Carta, forca } from './cartas';
import {
  type Acao,
  type EstadoPartida,
  acoesDisponiveis,
  forcaJogada,
  posicaoMaisFraca,
  rodadaAtual,
  timeDe,
} from './partida';

/** As 3 cartas que o assento recebeu nesta mão (as que tem + as que jogou). */
function maoOriginal(s: EstadoPartida, assento: number): Carta[] {
  const cartas = s.mao.cartas[assento].filter((c): c is Carta => !!c);
  for (const r of s.mao.rodadas) for (const j of r.jogadas) if (j.assento === assento) cartas.push(j.carta);
  return cartas;
}

/** Mão boa: uma manilha ou ao menos duas cartas 2 ou 3. */
export function maoBoa(s: EstadoPartida, assento: number): boolean {
  const cartas = maoOriginal(s, assento);
  if (cartas.some((c) => c.valor === s.mao.manilha)) return true;
  return cartas.filter((c) => c.valor === '2' || c.valor === '3').length >= 2;
}

function escolherCarta(s: EstadoPartida, assento: number): number {
  const m = s.mao;
  if (m.especial === 'ferro') return posicaoMaisFraca(s, assento);
  const jogadas = rodadaAtual(m).jogadas;
  const meuTime = timeDe(assento);
  let melhor = -Infinity;
  let doMeuTime = false;
  for (const j of jogadas) {
    const f = forcaJogada(j, m.manilha);
    if (f > melhor) {
      melhor = f;
      doMeuTime = timeDe(j.assento) === meuTime;
    } else if (f === melhor && timeDe(j.assento) !== meuTime) {
      doMeuTime = false;
    }
  }
  const fraca = posicaoMaisFraca(s, assento);
  if (jogadas.length > 0 && doMeuTime) return fraca;
  // menor carta que vence a mesa
  let escolha = -1;
  m.cartas[assento].forEach((c, i) => {
    if (!c) return;
    const f = forca(c, m.manilha);
    if (f > melhor && (escolha < 0 || f < forca(m.cartas[assento][escolha]!, m.manilha))) escolha = i;
  });
  return escolha >= 0 ? escolha : fraca;
}

/**
 * Decisão do bot para o assento, usando só o que aquele jogador veria.
 * Nunca pede truco, não encobre carta e não aumenta.
 */
export function decidirBot(s: EstadoPartida, assento: number): Acao | null {
  const a = acoesDisponiveis(s, assento);
  if (a.jogar) return { tipo: 'jogar', assento, posicao: escolherCarta(s, assento) };
  if (a.responder) return { tipo: 'responder', assento, resposta: maoBoa(s, assento) ? 'aceitar' : 'correr' };
  if (a.onze) return { tipo: 'onze', assento, decisao: maoBoa(s, assento) ? 'jogar' : 'correr' };
  return null;
}
