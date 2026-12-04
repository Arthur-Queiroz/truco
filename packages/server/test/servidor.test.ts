import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Cliente, mesaCheia, perfil, subirServidor } from './cliente';

type Servidor = Awaited<ReturnType<typeof subirServidor>>;
let srv: Servidor;
const abertos: Cliente[] = [];

beforeEach(async () => {
  srv = await subirServidor();
});
afterEach(async () => {
  for (const c of abertos.splice(0)) c.fechar();
  await srv.fechar();
});

function registrar(cs: Cliente[]) {
  abertos.push(...cs);
  return cs;
}

const chave = (c: { valor: string; naipe: string }) => `${c.valor}-${c.naipe}`;

/** Joga automaticamente: primeira carta disponível, às vezes encoberta; aceita truco; joga mão de onze. */
function autoJogar(c: Cliente, opcoes: { truco?: boolean; encobrir?: boolean } = {}) {
  let pendente = -1;
  const agir = async () => {
    const j = c.jogo;
    if (!j || !j.visao.acoes || j.pausado || pendente === j.versao) return;
    const a = j.visao.acoes;
    const versao = j.versao;
    let evento: string | null = null;
    let payload: Record<string, unknown> = { versao };
    if (a.onze) {
      evento = 'jogo:onze';
      payload.decisao = 'jogar';
    } else if (a.responder) {
      evento = 'jogo:responder';
      payload.resposta = 'aceitar';
    } else if (a.truco && opcoes.truco && j.visao.mao.valor === 1 && Math.random() < 0.3) {
      evento = 'jogo:truco';
    } else if (a.jogar) {
      const posicao = j.visao.mao.minhasCartas!.findIndex(Boolean);
      evento = 'jogo:jogar';
      payload = { ...payload, posicao, encoberta: !!(opcoes.encobrir && a.encobrir && Math.random() < 0.5) };
    }
    if (!evento) return;
    pendente = versao;
    const r = await c.pedir(evento, payload).catch(() => ({ ok: false }));
    if (!r.ok) {
      // limite de ações por segundo ou corrida de versão: tenta de novo
      pendente = -1;
      setTimeout(agir, 100);
    }
  };
  c.socket.on('jogo:estado', () => setTimeout(agir, 0));
  setTimeout(agir, 0);
}

describe('partida completa', () => {
  for (const formato of ['1x1', '2x2', '3x3'] as const) {
    it(`${formato} vai até o fim e não vaza cartas`, async () => {
      const { clientes } = await mesaCheia(srv.url, formato);
      registrar(clientes);
      const espectador = registrar([await new Cliente(srv.url).pronto()])[0];
      await espectador.ok('sala:entrar', { codigo: clientes[0].sala!.codigo, perfil: perfil('Olheiro') });
      for (const c of clientes) autoJogar(c, { truco: true, encobrir: true });
      await clientes[0].ok('sala:iniciar');
      await Promise.all(clientes.map((c) => c.esperar(() => c.sala?.estado === 'fim', 15000, 'fim'))).catch((e) => {
        for (const c of clientes) console.log(JSON.stringify({ fase: c.jogo?.visao.fase, eu: c.jogo?.visao.eu, versao: c.jogo?.versao, acoes: c.jogo?.visao.acoes, pedido: c.jogo?.visao.mao.pedido, vez: c.jogo?.visao.mao.vez, pausado: c.jogo?.pausado, ultimas: c.mensagens.slice(-3).map((m) => m.evento) }));
        throw e;
      });
      const placar = clientes[0].jogo!.visao.placar;
      expect(Math.max(...placar)).toBe(12);

      expect(verificarVazamentos([...clientes, espectador])).toBe(true);
    });
  }
});

/**
 * Para cada versão do jogo, a mão de cada jogador (vista por ele) não pode
 * aparecer em mensagens de outros, salvo parceiros na mão de onze. Cartas
 * encobertas de alguém nunca aparecem para os outros.
 */
function verificarVazamentos(clientes: Cliente[]) {
  const assentoDe = (c: Cliente) => c.jogo?.visao.eu ?? null;
  const maos = new Map<number, Map<number, Set<string>>>(); // versao → assento → cartas
  const encobertas = new Map<string, Set<string>>(); // "mão:assento" → cartas que encobriu
  const numeroDaVersao = new Map<number, number>();
  let viuEncoberta = false;
  for (const c of clientes)
    for (const { evento, dados } of c.mensagens)
      if (evento === 'jogo:estado' && dados) numeroDaVersao.set(dados.versao, dados.visao.mao.numero);

  for (const c of clientes) {
    for (const { evento, dados } of c.mensagens) {
      if (evento === 'jogo:estado' && dados?.visao.mao.minhasCartas) {
        const v = dados.versao as number;
        if (!maos.has(v)) maos.set(v, new Map());
        const cartas = new Set<string>(
          dados.visao.mao.minhasCartas.filter((p: any) => p?.carta).map((p: any) => chave(p.carta)),
        );
        maos.get(v)!.set(dados.visao.eu, cartas);
      }
      if (evento === 'jogo:eventos') {
        for (const e of dados.eventos) {
          if (e.tipo === 'jogou' && e.encoberta && e.carta) {
            viuEncoberta = true;
            const k = `${numeroDaVersao.get(dados.versao)}:${e.assento}`;
            if (!encobertas.has(k)) encobertas.set(k, new Set());
            encobertas.get(k)!.add(chave(e.carta));
          }
        }
      }
    }
  }

  for (const c of clientes) {
    const eu = assentoDe(c);
    for (const { evento, dados } of c.mensagens) {
      if (evento !== 'jogo:estado' && evento !== 'jogo:eventos') continue;
      if (!dados) continue;
      const texto = JSON.stringify(dados);
      const v = dados.versao as number;
      const parceirosVisiveis = new Set<number>(
        evento === 'jogo:estado' ? dados.visao.mao.cartasParceiros.map((p: any) => p.assento) : [],
      );
      for (const [assento, cartas] of maos.get(v) ?? []) {
        if (assento === eu || parceirosVisiveis.has(assento)) continue;
        for (const k of cartas) {
          const [valor, naipe] = k.split('-');
          expect(texto, `assento ${eu} viu carta do ${assento} (v${v})`).not.toContain(
            `"valor":"${valor}","naipe":"${naipe}"`,
          );
        }
      }
      for (const [k, cartas] of encobertas) {
        const [numero, assentoTxt] = k.split(':');
        const assento = Number(assentoTxt);
        if (assento === eu || Number(numero) !== numeroDaVersao.get(v)) continue;
        for (const k of cartas) {
          const [valor, naipe] = k.split('-');
          expect(texto, `assento ${eu} viu encoberta do ${assento}`).not.toContain(`"valor":"${valor}","naipe":"${naipe}"`);
        }
      }
      if (evento === 'jogo:estado' && dados.visao.mao.cartasParceiros.length > 0) {
        expect(dados.visao.fase).toBe('mao_de_onze');
        expect(eu! % 2).toBe(dados.visao.mao.timeOnze);
      }
    }
  }
  return viuEncoberta;
}

describe('sala', () => {
  it('lista só salas públicas, sem recarregar', async () => {
    const [a, b, home] = registrar(await Promise.all([1, 2, 3].map(() => new Cliente(srv.url).pronto())));
    await home.ok('home:assinar');
    await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '2x2', baralho: 'sujo', visibilidade: 'publica', tempo: true, nome: 'Boteco' } });
    await b.ok('sala:criar', { perfil: perfil('Bia'), config: { formato: '1x1', baralho: 'limpo', visibilidade: 'privada', tempo: true } });
    await home.esperar(() => home.mensagens.some((m) => m.evento === 'home:salas' && m.dados.length === 1), 2000, 'lista');
    const ultima = home.mensagens.filter((m) => m.evento === 'home:salas').at(-1)!.dados;
    expect(ultima).toHaveLength(1);
    expect(ultima[0]).toMatchObject({ nome: 'Boteco', formato: '2x2', capacidade: 4, estado: 'lobby' });
  });

  it('iniciar exige mesa completa e só o criador', async () => {
    const [a, b] = registrar(await Promise.all([1, 2].map(() => new Cliente(srv.url).pronto())));
    const { codigo } = await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'publica', tempo: true } });
    await b.ok('sala:entrar', { codigo, perfil: perfil('Bia') });
    await a.ok('sala:sentar', { assento: 0 });
    expect((await a.pedir('sala:iniciar')).ok).toBe(false);
    await b.ok('sala:sentar', { assento: 1 });
    const r = await b.pedir('sala:iniciar');
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'criador' } });
    await a.ok('sala:iniciar');
    await b.esperar(() => b.sala?.estado === 'jogando');
  });

  it('apelidos repetidos ganham número e código é case-insensitive', async () => {
    const [a, b] = registrar(await Promise.all([1, 2].map(() => new Cliente(srv.url).pronto())));
    const { codigo } = await a.ok('sala:criar', { perfil: perfil('Zé'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'privada', tempo: true } });
    await b.ok('sala:entrar', { codigo: codigo.toLowerCase(), perfil: perfil('zé') });
    await b.esperar(() => b.sala?.membros.length === 2);
    expect(b.sala!.membros.map((m) => m.apelido)).toEqual(['Zé', 'zé 2']);
  });

  it('expulso não volta', async () => {
    const [a, b] = registrar(await Promise.all([1, 2].map(() => new Cliente(srv.url).pronto())));
    const { codigo } = await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'publica', tempo: true } });
    await b.ok('sala:entrar', { codigo, perfil: perfil('Bia') });
    await a.esperar(() => a.sala?.membros.length === 2);
    const idB = a.sala!.membros[1].id;
    await a.ok('sala:expulsar', { membroId: idB });
    await b.esperar(() => b.mensagens.some((m) => m.evento === 'sala:encerrada' && m.dados.motivo === 'expulso'));
    expect((await b.pedir('sala:entrar', { codigo, perfil: perfil('Bia') })).ok).toBe(false);
  });

  it('criador que sai passa a sala ao mais antigo', async () => {
    const [a, b, c] = registrar(await Promise.all([1, 2, 3].map(() => new Cliente(srv.url).pronto())));
    const { codigo } = await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'publica', tempo: true } });
    await b.ok('sala:entrar', { codigo, perfil: perfil('Bia') });
    await c.ok('sala:entrar', { codigo, perfil: perfil('Cau') });
    await a.ok('sala:sair');
    await c.esperar(() => c.sala?.membros.length === 2);
    const bia = c.sala!.membros.find((m) => m.apelido === 'Bia')!;
    expect(c.sala!.criadorId).toBe(bia.id);
  });
});

describe('bots no lobby', () => {
  it('uma pessoa joga 2x2 contra bots até o fim', async () => {
    const [a] = registrar([await new Cliente(srv.url).pronto()]);
    await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '2x2', baralho: 'sujo', visibilidade: 'publica', tempo: false } });
    await a.ok('sala:sentar', { assento: 0 });
    for (const i of [1, 2, 3]) await a.ok('sala:bot', { assento: i, bot: true });
    await a.esperar(() => a.sala!.assentos.filter((x) => x.bot).length === 3);
    const nomes = a.sala!.assentos.slice(1).map((x) => x.nomeBot);
    expect(new Set(nomes).size).toBe(3);
    autoJogar(a, { truco: true });
    await a.ok('sala:iniciar');
    await a.esperar(() => a.sala?.estado === 'fim', 20000, 'fim');
    expect(Math.max(...a.jogo!.visao.placar)).toBe(12);
    // Os bots do lobby continuam para a revanche e para a volta ao lobby.
    expect(a.sala!.assentos.slice(1).map((x) => x.nomeBot)).toEqual(nomes);
    await a.ok('sala:lobby');
    await a.esperar(() => a.sala?.estado === 'lobby');
    expect(a.sala!.assentos.slice(1).every((x) => x.bot)).toBe(true);
  });

  it('regras: só o criador, só em cadeira livre, sentar tira o bot, mesa só de bots não começa', async () => {
    const [a, b] = registrar(await Promise.all([1, 2].map(() => new Cliente(srv.url).pronto())));
    const { codigo } = await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'publica', tempo: true } });
    await b.ok('sala:entrar', { codigo, perfil: perfil('Bia') });
    expect(await b.pedir('sala:bot', { assento: 0, bot: true })).toMatchObject({ ok: false, erro: { codigo: 'criador' } });

    await b.ok('sala:sentar', { assento: 0 });
    expect(await a.pedir('sala:bot', { assento: 0, bot: true })).toMatchObject({ ok: false, erro: { codigo: 'ocupada' } });

    await b.ok('sala:sentar', { assento: null });
    await a.ok('sala:bot', { assento: 0, bot: true });
    await a.ok('sala:bot', { assento: 1, bot: true });
    expect(await a.pedir('sala:iniciar')).toMatchObject({ ok: false, erro: { codigo: 'mesa_incompleta' } });
    await a.esperar(() => a.sala!.assentos.every((x) => x.bot));

    // Bia senta no lugar de um bot; o criador tira o outro.
    await b.ok('sala:sentar', { assento: 1 });
    await a.ok('sala:bot', { assento: 0, bot: false });
    await a.esperar(() => !a.sala!.assentos[0].bot && !a.sala!.assentos[1].bot && !!a.sala!.assentos[1].membroId);
    expect(a.sala!.assentos[1].nomeBot).toBeNull();

    // Com Bia contra um bot, a partida começa.
    await a.ok('sala:bot', { assento: 0, bot: true });
    await a.ok('sala:iniciar');
    await b.esperar(() => b.sala?.estado === 'jogando');
    expect(await a.pedir('sala:bot', { assento: 0, bot: false })).toMatchObject({ ok: false, erro: { codigo: 'estado' } });
  });
});

describe('partida em rede', () => {
  it('sinais só chegam aos parceiros', async () => {
    const { clientes, codigo } = await mesaCheia(srv.url, '2x2');
    registrar(clientes);
    const espectador = registrar([await new Cliente(srv.url).pronto()])[0];
    await espectador.ok('sala:entrar', { codigo, perfil: perfil('Olheiro') });
    await clientes[0].ok('sala:iniciar');
    await Promise.all(clientes.map((c) => c.esperar(() => !!c.jogo)));
    // mão de ferro nunca na 1ª mão; o sinal deve ir para 0 e 2
    await clientes[0].ok('sinal:enviar', { sinal: 'zap' });
    await clientes[2].esperar(() => clientes[2].mensagens.some((m) => m.evento === 'sinal'));
    await new Promise((r) => setTimeout(r, 100));
    for (const c of [clientes[1], clientes[3], espectador]) {
      expect(c.mensagens.some((m) => m.evento === 'sinal')).toBe(false);
    }
  });

  it('versão antiga é rejeitada; truco e resposta funcionam', async () => {
    const { clientes } = await mesaCheia(srv.url, '1x1');
    registrar(clientes);
    await clientes[0].ok('sala:iniciar');
    await Promise.all(clientes.map((c) => c.esperar(() => !!c.jogo)));
    const j = clientes[0].jogo!;
    const vez = clientes.find((c) => c.jogo!.visao.eu === j.visao.mao.vez)!;
    const outro = clientes.find((c) => c !== vez)!;
    expect(await vez.pedir('jogo:truco', { versao: j.versao - 1 })).toMatchObject({ ok: false, erro: { codigo: 'versao' } });
    await vez.ok('jogo:truco', { versao: vez.jogo!.versao });
    await outro.esperar(() => !!outro.jogo?.visao.acoes?.responder);
    await outro.ok('jogo:responder', { resposta: 'aceitar', versao: outro.jogo!.versao });
    await vez.esperar(() => vez.jogo?.visao.mao.valor === 3);
  });

  it('tempo esgotado joga a carta mais fraca', async () => {
    const { clientes } = await mesaCheia(srv.url, '1x1', { tempo: true });
    registrar(clientes);
    await clientes[0].ok('sala:iniciar');
    await Promise.all(clientes.map((c) => c.esperar(() => !!c.jogo)));
    expect(clientes[0].jogo!.prazo).not.toBeNull();
    await clientes[0].esperar(() => (clientes[0].jogo?.visao.mao.rodadas[0].jogadas.length ?? 0) >= 1, 2000, 'auto jogada');
  });

  it('reconexão devolve a mesma cadeira e as mesmas cartas; depois do prazo o bot joga', async () => {
    const { clientes } = await mesaCheia(srv.url, '1x1');
    registrar(clientes);
    await clientes[0].ok('sala:iniciar');
    await Promise.all(clientes.map((c) => c.esperar(() => !!c.jogo)));
    const [a, b] = clientes;
    const assentoB = b.jogo!.visao.eu;
    const cartas = JSON.stringify(b.jogo!.visao.mao.minhasCartas);
    b.fechar();
    await a.esperar(() => (a.sala?.pausa.length ?? 0) === 1 && !!a.jogo?.pausado, 2000, 'pausa');

    const b2 = registrar([await new Cliente(srv.url, b.token).pronto()])[0];
    await b2.ok('sala:entrar', { codigo: a.sala!.codigo, perfil: perfil('Jogador1') });
    await b2.esperar(() => !!b2.jogo);
    expect(b2.jogo!.visao.eu).toBe(assentoB);
    expect(JSON.stringify(b2.jogo!.visao.mao.minhasCartas)).toBe(cartas);
    await a.esperar(() => a.jogo?.pausado === false, 2000, 'retomar');

    // agora cai de vez: o bot assume e o jogo continua sozinho até a vez de A
    b2.fechar();
    await a.esperar(() => a.sala?.assentos[assentoB!].bot === true, 3000, 'bot');
    autoJogar(a);
    await a.esperar(() => (a.jogo?.visao.mao.numero ?? 0) >= 2, 5000, 'segunda mão');
  });

  it('criador encerra a partida; espectador pede cadeira de bot', async () => {
    const { clientes, codigo } = await mesaCheia(srv.url, '1x1');
    registrar(clientes);
    const [a, b] = clientes;
    const c = registrar([await new Cliente(srv.url).pronto()])[0];
    await c.ok('sala:entrar', { codigo, perfil: perfil('Cau') });
    await a.ok('sala:iniciar');
    await b.esperar(() => !!b.jogo);
    await b.ok('sala:sair');
    await a.esperar(() => a.sala?.assentos[1].bot === true);
    await c.ok('sala:pedirCadeira', { assento: 1 });
    await a.esperar(() => (a.sala?.pedidosCadeira.length ?? 0) === 1);
    expect(c.sala!.pedidosCadeira).toHaveLength(0); // só o criador vê
    await a.ok('sala:decidirCadeira', { pedidoId: a.sala!.pedidosCadeira[0].id, aprovar: true });
    await c.esperar(() => c.jogo?.visao.eu === 1, 2000, 'cadeira');
    expect(c.jogo!.visao.mao.minhasCartas).not.toBeNull();
    await a.ok('sala:encerrarPartida');
    await c.esperar(() => c.sala?.estado === 'lobby' && c.jogo === null);
  });
});

describe('segurança', () => {
  it('rejeita token inválido e payload inválido', async () => {
    const ruim = registrar([new Cliente(srv.url, 'curto')])[0];
    await new Promise((r) => setTimeout(r, 200));
    expect(ruim.socket.connected).toBe(false);
    const c = registrar([await new Cliente(srv.url).pronto()])[0];
    expect(await c.pedir('sala:criar', { perfil: { apelido: 'x' } })).toMatchObject({ ok: false, erro: { codigo: 'invalido' } });
    expect(await c.pedir('jogo:jogar', { posicao: 0, versao: 0 })).toMatchObject({ ok: false });
  });

  it('limita criação de salas', async () => {
    const c = registrar([await new Cliente(srv.url).pronto()])[0];
    const cfg = { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'privada', tempo: true } };
    for (let i = 0; i < 3; i++) await c.ok('sala:criar', cfg);
    expect(await c.pedir('sala:criar', cfg)).toMatchObject({ ok: false, erro: { codigo: 'devagar' } });
  });

  it('nova aba assume a sessão', async () => {
    const a = registrar([await new Cliente(srv.url).pronto()])[0];
    await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'privada', tempo: true } });
    const a2 = registrar([await new Cliente(srv.url, a.token).pronto()])[0];
    await a.esperar(() => a.mensagens.some((m) => m.evento === 'sala:encerrada' && m.dados.motivo === 'sessao_substituida'));
    await a2.esperar(() => !!a2.sala);
    expect(a2.sala!.membros).toHaveLength(1);
  });

  it('sala vazia é apagada', async () => {
    const a = new Cliente(srv.url);
    await a.pronto();
    await a.ok('sala:criar', { perfil: perfil('Ana'), config: { formato: '1x1', baralho: 'sujo', visibilidade: 'publica', tempo: true } });
    expect(srv.gerente.totalSalas).toBe(1);
    a.fechar();
    await new Promise((r) => setTimeout(r, 800));
    expect(srv.gerente.totalSalas).toBe(0);
  });
});
