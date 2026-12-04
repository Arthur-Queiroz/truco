import { describe, expect, it } from 'vitest';
import {
  aplicar,
  criarBaralho,
  criarPartida,
  decidirBot,
  embaralhar,
  forca,
  manilhaDe,
  proximaMao,
  vencedorDaMao,
} from '../src';
import { baralho, c, jogar, jogarSeq, partida } from './util';

describe('manilha e força', () => {
  it('1. vira define a manilha, em ciclo', () => {
    expect(manilhaDe(c('7o'), 'sujo')).toBe('Q');
    expect(manilhaDe(c('3o'), 'sujo')).toBe('4');
    expect(manilhaDe(c('3o'), 'limpo')).toBe('Q');
    expect(manilhaDe(c('Ko'), 'limpo')).toBe('A');
  });

  it('2. zap > copas > espadilha > pica-fumo', () => {
    const m = 'Q';
    expect(forca(c('Qp'), m)).toBeGreaterThan(forca(c('Qc'), m));
    expect(forca(c('Qc'), m)).toBeGreaterThan(forca(c('Qe'), m));
    expect(forca(c('Qe'), m)).toBeGreaterThan(forca(c('Qo'), m));
    expect(forca(c('Qo'), m)).toBeGreaterThan(forca(c('3p'), m));
  });

  it('3. comuns de mesmo valor empatam', () => {
    let s = partida([['3o', '4o', '5o'], ['3p', '4e', '5e']], '7o');
    s = jogarSeq(s, [[0, '3o'], [1, '3p']]);
    expect(s.mao.rodadas[0].resultado).toBe('empate');
  });

  it('4. no 2x2 os dois maiores do mesmo time não empatam', () => {
    let s = partida(
      [['3o', '4o', '5o'], ['2o', '4e', '5e'], ['3p', '4c', '5c'], ['2p', '4p', '5p']],
      '7o',
    );
    s = jogarSeq(s, [[0, '3o'], [1, '2o'], [2, '3p'], [3, '2p']]);
    expect(s.mao.rodadas[0].resultado).toBe(0);
    expect(s.mao.vez).toBe(0); // quem jogou primeiro a vencedora começa
  });
});

describe('5. empates', () => {
  it('tabela', () => {
    expect(vencedorDaMao(['empate', 1])).toBe(1);
    expect(vencedorDaMao(['empate', 'empate'])).toBeUndefined();
    expect(vencedorDaMao(['empate', 'empate', 0])).toBe(0);
    expect(vencedorDaMao([0, 'empate'])).toBe(0);
    expect(vencedorDaMao([1, 0, 'empate'])).toBe(1);
    expect(vencedorDaMao(['empate', 'empate', 'empate'])).toBeNull();
    expect(vencedorDaMao([0, 0])).toBe(0);
    expect(vencedorDaMao([0, 1])).toBeUndefined();
    expect(vencedorDaMao([0, 1, 1])).toBe(1);
  });

  it('empate começa por quem jogou primeiro uma das empatadas', () => {
    let s = partida([['3o', '4o', '5o'], ['3p', '4e', '5e']], '7o');
    s = jogarSeq(s, [[0, '3o'], [1, '3p']]);
    expect(s.mao.vez).toBe(0);
  });

  it('três empates: ninguém pontua', () => {
    let s = partida([['3o', '4o', '5o'], ['3p', '4e', '5e']], '7o');
    s = jogarSeq(s, [[0, '3o'], [1, '3p'], [0, '4o'], [1, '4e'], [0, '5o'], [1, '5e']]);
    expect(s.fase).toBe('fim_da_mao');
    expect(s.mao.resultado).toEqual({ vencedor: null, pontos: 0, motivo: 'empate' });
    expect(s.placar).toEqual([0, 0]);
  });
});

describe('truco', () => {
  const base = () => partida([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');

  it('6. correr em cada degrau dá o valor anterior', () => {
    const esperado: [string[], number][] = [
      [[], 1],
      [['aumentar'], 3],
      [['aumentar', 'aumentar'], 6],
      [['aumentar', 'aumentar', 'aumentar'], 9],
    ];
    for (const [aumentos, pontos] of esperado) {
      let s = aplicar(base(), { tipo: 'truco', assento: 0 }).estado;
      let respondendo = 1;
      for (const _ of aumentos) {
        s = aplicar(s, { tipo: 'responder', assento: respondendo, resposta: 'aumentar' }).estado;
        respondendo = respondendo === 1 ? 0 : 1;
      }
      s = aplicar(s, { tipo: 'responder', assento: respondendo, resposta: 'correr' }).estado;
      const quemPediu = respondendo === 1 ? 0 : 1;
      expect(s.placar[quemPediu]).toBe(pontos);
    }
  });

  it('não aumenta além de 12', () => {
    let s = aplicar(base(), { tipo: 'truco', assento: 0 }).estado;
    s = aplicar(s, { tipo: 'responder', assento: 1, resposta: 'aumentar' }).estado; // 6
    s = aplicar(s, { tipo: 'responder', assento: 0, resposta: 'aumentar' }).estado; // 9
    s = aplicar(s, { tipo: 'responder', assento: 1, resposta: 'aumentar' }).estado; // 12
    expect(s.mao.pedido?.valor).toBe(12);
    expect(() => aplicar(s, { tipo: 'responder', assento: 0, resposta: 'aumentar' })).toThrow();
    s = aplicar(s, { tipo: 'responder', assento: 0, resposta: 'aceitar' }).estado;
    expect(s.mao.valor).toBe(12);
  });

  it('7. o mesmo time não aumenta duas vezes seguidas', () => {
    let s = aplicar(base(), { tipo: 'truco', assento: 0 }).estado;
    s = aplicar(s, { tipo: 'responder', assento: 1, resposta: 'aceitar' }).estado;
    expect(s.mao.valor).toBe(3);
    expect(s.fase).toBe('jogando');
    expect(s.mao.vez).toBe(0); // volta para quem estava na vez
    expect(() => aplicar(s, { tipo: 'truco', assento: 0 })).toThrow();
    s = aplicar(s, jogar(s, 0, '3o')).estado;
    // agora o adversário pode pedir seis
    s = aplicar(s, { tipo: 'truco', assento: 1 }).estado;
    expect(s.mao.pedido?.valor).toBe(6);
  });

  it('8. truco fora da vez é rejeitado', () => {
    expect(() => aplicar(base(), { tipo: 'truco', assento: 1 })).toThrow(/truco/);
  });

  it('a resposta de qualquer adversário vale pelo time (2x2)', () => {
    let s = partida(
      [['3o', '4o', '5o'], ['2o', '4e', '5e'], ['3p', '4c', '5c'], ['2p', '4p', '5p']],
      '7o',
    );
    s = aplicar(s, { tipo: 'truco', assento: 0 }).estado;
    expect(() => aplicar(s, { tipo: 'responder', assento: 2, resposta: 'aceitar' })).toThrow();
    s = aplicar(s, { tipo: 'responder', assento: 3, resposta: 'aceitar' }).estado;
    expect(s.mao.valor).toBe(3);
    expect(() => aplicar(s, { tipo: 'responder', assento: 1, resposta: 'aceitar' })).toThrow();
  });
});

describe('mão de onze e de ferro', () => {
  function comPlacar(maos: string[][], placar: [number, number]) {
    const s = partida(maos, '7o');
    s.placar = placar;
    // força a nova mão a considerar o placar
    s.fase = 'fim_da_mao';
    const n = maos.length;
    s.mao.pe = (n - 2 + n) % n; // próxima mão terá pé n-1
    return proximaMao(s, baralho(maos, '7o')).estado;
  }

  it('9. jogar vale 3', () => {
    let s = comPlacar([['3o', '4o', '5o'], ['2p', '4e', '5e']], [11, 5]);
    expect(s.fase).toBe('mao_de_onze');
    expect(s.mao.timeOnze).toBe(0);
    expect(() => aplicar(s, { tipo: 'onze', assento: 1, decisao: 'jogar' })).toThrow();
    s = aplicar(s, { tipo: 'onze', assento: 0, decisao: 'jogar' }).estado;
    expect(s.mao.valor).toBe(3);
    expect(() => aplicar(s, { tipo: 'truco', assento: 0 })).toThrow();
  });

  it('9. correr dá 1 ao adversário', () => {
    let s = comPlacar([['3o', '4o', '5o'], ['2p', '4e', '5e']], [11, 5]);
    s = aplicar(s, { tipo: 'onze', assento: 0, decisao: 'correr' }).estado;
    expect(s.placar).toEqual([11, 6]);
  });

  it('9. empate de votos no 2x2: vale o mão do time', () => {
    const maos = [['3o', '4o', '5o'], ['2o', '4e', '5e'], ['3p', '4c', '5c'], ['2p', '4p', '5p']];
    // pé = 3 → ordem 0,1,2,3; o mão do time 0 é o assento 0
    let s = comPlacar(maos, [11, 3]);
    expect(s.mao.pe).toBe(3);
    s = aplicar(s, { tipo: 'onze', assento: 2, decisao: 'correr' }).estado;
    expect(s.fase).toBe('mao_de_onze');
    s = aplicar(s, { tipo: 'onze', assento: 0, decisao: 'jogar' }).estado;
    expect(s.fase).toBe('jogando');
    expect(s.mao.valor).toBe(3);
  });

  it('abstenção não conta; todos abstendo = correr', () => {
    const maos = [['3o', '4o', '5o'], ['2o', '4e', '5e'], ['3p', '4c', '5c'], ['2p', '4p', '5p']];
    let s = comPlacar(maos, [11, 3]);
    s = aplicar(s, { tipo: 'onze', assento: 0, decisao: 'abster' }).estado;
    s = aplicar(s, { tipo: 'onze', assento: 2, decisao: 'jogar' }).estado;
    expect(s.mao.valor).toBe(3);
    let t = comPlacar(maos, [11, 3]);
    t = aplicar(t, { tipo: 'onze', assento: 0, decisao: 'abster' }).estado;
    t = aplicar(t, { tipo: 'onze', assento: 2, decisao: 'abster' }).estado;
    expect(t.placar).toEqual([11, 4]);
  });

  it('10. mão de ferro: sem truco, sem encoberta, vale 1 e decide a partida', () => {
    let s = comPlacar([['3o', '4o', '5o'], ['2p', '4e', '5e']], [11, 11]);
    expect(s.mao.especial).toBe('ferro');
    expect(s.fase).toBe('jogando');
    expect(() => aplicar(s, { tipo: 'truco', assento: 0 })).toThrow();
    s = jogarSeq(s, [[0, '3o'], [1, '2p']]);
    expect(() => aplicar(s, jogar(s, 0, '4o', true))).toThrow();
    s = jogarSeq(s, [[0, '4o'], [1, '4e']]);
    expect(s.fase).toBe('fim_da_partida');
    expect(s.vencedor).toBe(0);
    expect(s.placar).toEqual([12, 11]);
  });
});

describe('carta encoberta', () => {
  it('11. na 1ª rodada é rejeitada', () => {
    const s = partida([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');
    expect(() => aplicar(s, jogar(s, 0, '3o', true))).toThrow(/encoberta/i);
  });

  it('perde para qualquer aberta; duas encobertas empatam', () => {
    let s = partida([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');
    s = jogarSeq(s, [[0, '3o'], [1, '2p'], [0, '4o', true], [1, '4e']]);
    expect(s.mao.rodadas[1].resultado).toBe(1);
    let t = partida([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');
    t = jogarSeq(t, [[0, '3o'], [1, '2p'], [0, '5o', true], [1, '5e', true]]);
    expect(t.mao.rodadas[1].resultado).toBe('empate');
    expect(t.fase).toBe('fim_da_mao');
    expect(t.mao.resultado?.vencedor).toBe(0); // 2ª empatada: quem ganhou a 1ª
  });
});

describe('placar e baralho', () => {
  it('12. placar que passaria de 12 encerra em vitória', () => {
    let s = partida([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');
    s.placar = [10, 0];
    s = aplicar(s, { tipo: 'truco', assento: 0 }).estado;
    s = aplicar(s, { tipo: 'responder', assento: 1, resposta: 'aceitar' }).estado;
    s = jogarSeq(s, [[0, '3o'], [1, '4e'], [0, '5o'], [1, '5e']]);
    expect(s.placar).toEqual([12, 0]);
    expect(s.fase).toBe('fim_da_partida');
    expect(s.vencedor).toBe(0);
  });

  it('13. limpo em 3x3: 18 cartas e a vira, sem repetição', () => {
    const deck = embaralhar(criarBaralho('limpo'), Math.random);
    expect(deck).toHaveLength(24);
    const s = criarPartida({ jogadores: 6, baralho: 'limpo' }, 0, deck);
    const todas = [...s.mao.cartas.flat(), s.mao.vira].map((x) => `${x!.valor}${x!.naipe}`);
    expect(todas).toHaveLength(19);
    expect(new Set(todas).size).toBe(19);
  });

  it('o pé roda a cada mão', () => {
    let s = partida([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');
    expect(s.mao.pe).toBe(1);
    s = aplicar(s, { tipo: 'truco', assento: 0 }).estado;
    s = aplicar(s, { tipo: 'responder', assento: 1, resposta: 'correr' }).estado;
    s = proximaMao(s, criarBaralho('sujo')).estado;
    expect(s.mao.pe).toBe(0);
    expect(s.mao.vez).toBe(1);
  });
});

describe('bot', () => {
  it('joga a menor que vence; se não vence, a menor', () => {
    let s = partida([['3o', '4o', '5o'], ['2p', 'Ke', '6e']], '7o');
    s = jogarSeq(s, [[0, '5o']]);
    expect(decidirBot(s, 1)).toEqual({ tipo: 'jogar', assento: 1, posicao: 2 }); // 6e
    let t = partida([['3o', '4o', '5o'], ['Ap', 'Ke', '6e']], '7o');
    t = jogarSeq(t, [[0, '3o']]);
    expect(decidirBot(t, 1)).toEqual({ tipo: 'jogar', assento: 1, posicao: 2 }); // menor
  });

  it('com parceiro ganhando, joga a menor', () => {
    let s = partida(
      [['3o', '4o', '5o'], ['2o', '4e', '5e'], ['Qp', 'Kc', '6c'], ['2p', '4p', '5p']],
      '7o',
    );
    s = jogarSeq(s, [[0, '3o'], [1, '2o']]);
    expect(decidirBot(s, 2)).toEqual({ tipo: 'jogar', assento: 2, posicao: 2 });
  });

  it('aceita truco com manilha, corre sem mão boa', () => {
    let s = partida([['3o', '4o', '5o'], ['Qp', '4e', '5e']], '7o');
    s = aplicar(s, { tipo: 'truco', assento: 0 }).estado;
    expect(decidirBot(s, 1)).toMatchObject({ resposta: 'aceitar' });
    let t = partida([['3o', '4o', '5o'], ['Kp', '4e', '5e']], '7o');
    t = aplicar(t, { tipo: 'truco', assento: 0 }).estado;
    expect(decidirBot(t, 1)).toMatchObject({ resposta: 'correr' });
  });

  it('partidas inteiras só com bots terminam', () => {
    for (const n of [2, 4, 6] as const) {
      for (const tipo of ['sujo', 'limpo'] as const) {
        let s = criarPartida({ jogadores: n, baralho: tipo }, 0, embaralhar(criarBaralho(tipo), Math.random));
        let guarda = 0;
        while (s.fase !== 'fim_da_partida' && guarda++ < 5000) {
          if (s.fase === 'fim_da_mao') {
            s = proximaMao(s, embaralhar(criarBaralho(tipo), Math.random)).estado;
            continue;
          }
          const quem = s.fase === 'jogando' ? s.mao.vez : s.fase === 'mao_de_onze' ? (s.mao.timeOnze as number) : 0;
          const assento = s.fase === 'mao_de_onze'
            ? [...Array(n).keys()].find((a) => a % 2 === s.mao.timeOnze && s.mao.votosOnze[a] === undefined)!
            : quem;
          const acao = decidirBot(s, assento);
          expect(acao).not.toBeNull();
          s = aplicar(s, acao!).estado;
        }
        expect(s.fase).toBe('fim_da_partida');
        expect(Math.max(...s.placar)).toBe(12);
      }
    }
  });
});

describe('baralho', () => {
  it('sujo tem 40 cartas únicas', () => {
    const b = criarBaralho('sujo');
    expect(new Set(b.map((x) => x.valor + x.naipe)).size).toBe(40);
  });
  it('baralho de teste respeita as mãos', () => {
    const b = baralho([['3o', '4o', '5o'], ['2p', '4e', '5e']], '7o');
    expect(b.slice(0, 7).map((x) => x.valor + x.naipe[0])).toEqual(['3o', '4o', '5o', '2p', '4e', '5e', '7o']);
  });
});
