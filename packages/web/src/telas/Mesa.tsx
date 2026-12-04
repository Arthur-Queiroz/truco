import { type Carta as TCarta, NOME_MANILHA } from '@truco/engine';
import {
  type EstadoSalaMsg,
  type EventoVisivel,
  type MembroPublico,
  REACOES,
  SINAIS,
  type RodadaVisivel,
  type VisaoJogo,
} from '@truco/shared';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, avatarDoBot, EXPRESSAO_DO_SINAL, type Expressao } from '../arte/Avatar';
import { Carta } from '../arte/Carta';
import { Chat, Dialogo, useFechaAoClicarFora, useMidia, useRestante } from '../comum';
import { nomeTime, posicaoAssento, posicaoJogada } from '../layout';
import { lerEstado, ouvirEfemeros, pedir, sair, useEstado } from '../net';
import { alternarMudo, estaMudo, som } from '../som';
import { Lousa } from './Lousa';

const GRITOS: Record<number, string> = { 3: 'TRUCO!', 6: 'SEIS!', 9: 'NOVE!', 12: 'DOZE!' };
const chaveCarta = (c: TCarta) => `${c.valor}-${c.naipe}`;

interface InfoAssento {
  assento: number;
  membro: MembroPublico | null;
  bot: boolean;
  nome: string;
  nomeBot: string | null;
}

function infoAssentos(sala: EstadoSalaMsg): InfoAssento[] {
  return sala.assentos.map((a, i) => {
    const membro = sala.membros.find((m) => m.id === a.membroId) ?? null;
    const nome = membro ? (a.bot ? `${membro.apelido} (bot)` : membro.apelido) : (a.nomeBot ?? 'Bot');
    return { assento: i, membro, bot: a.bot, nome, nomeBot: a.nomeBot };
  });
}

// ---------- efeitos visuais disparados por eventos ----------

function useEfeitos(sala: EstadoSalaMsg) {
  const [grito, setGrito] = useState<{ id: number; texto: string; menor?: boolean } | null>(null);
  const [expressoes, setExpressoes] = useState<Record<string, Expressao>>({});
  const [baloes, setBaloes] = useState<Record<string, { id: number; texto: string }>>({});
  const [embaralhando, setEmbaralhando] = useState(0);
  const tremor = useAnimationControls();
  const reduzido = useReducedMotion();
  const salaRef = useRef(sala);
  salaRef.current = sala;

  useEffect(() => {
    let id = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const depois = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    const chaveDoAssento = (a: number) => salaRef.current.assentos[a]?.membroId ?? `bot-${a}`;
    const expressar = (chave: string, e: Expressao, ms: number) => {
      setExpressoes((x) => ({ ...x, [chave]: e }));
      depois(ms, () =>
        setExpressoes((x) => {
          if (x[chave] !== e) return x;
          const { [chave]: _, ...resto } = x;
          return resto;
        }),
      );
    };
    const gritar = (texto: string, menor = false) => {
      const g = { id: ++id, texto, menor };
      setGrito(g);
      depois(menor ? 1000 : 1300, () => setGrito((x) => (x?.id === g.id ? null : x)));
    };

    const tratar = (e: EventoVisivel) => {
      const eu = lerEstado().jogo?.visao.eu ?? null;
      switch (e.tipo) {
        case 'distribuiu':
          setEmbaralhando(++id);
          som.distribuir(6);
          depois(900, () => setEmbaralhando(0));
          break;
        case 'jogou':
          som.jogar();
          break;
        case 'pediu':
        case 'aumentou':
          gritar(GRITOS[e.valor] ?? 'TRUCO!');
          som.truco();
          expressar(chaveDoAssento(e.assento), 'exaltado', 1300);
          if (!reduzido) void tremor.start({ x: [0, -10, 10, -7, 7, -3, 0], transition: { duration: 0.5 } });
          break;
        case 'aceitou':
          gritar('Desce!', true);
          break;
        case 'correu':
          gritar('Correu!', true);
          break;
        case 'onze':
          gritar(e.decisao === 'jogar' ? 'Vamos jogar!' : 'Correram da mão de onze', true);
          break;
        case 'fim_mao':
          if (e.resultado.vencedor !== null) som.ponto();
          break;
        case 'fim_partida':
          if (eu !== null && e.vencedor === eu % 2) som.vitoria();
          else som.derrota();
          break;
      }
    };

    const parar = ouvirEfemeros((ef) => {
      if (ef.tipo === 'jogo') ef.msg.eventos.forEach(tratar);
      if (ef.tipo === 'sinal') expressar(ef.dados.membroId, EXPRESSAO_DO_SINAL[ef.dados.sinal], 1700);
      if (ef.tipo === 'reacao') {
        const texto = REACOES.find((r) => r.id === ef.dados.reacao)?.texto ?? '';
        const b = { id: ++id, texto };
        setBaloes((x) => ({ ...x, [ef.dados.membroId]: b }));
        depois(2600, () =>
          setBaloes((x) => {
            if (x[ef.dados.membroId]?.id !== b.id) return x;
            const { [ef.dados.membroId]: _, ...resto } = x;
            return resto;
          }),
        );
      }
    });
    return () => {
      parar();
      timers.forEach(clearTimeout);
    };
  }, [tremor, reduzido]);

  return { grito, expressoes, baloes, embaralhando, tremor };
}

/** Mantém a rodada recém-resolvida na mesa por um instante antes de recolher. */
function useRodadaExibida(visao: VisaoJogo) {
  const rodadas = visao.mao.rodadas;
  const atual = rodadas[rodadas.length - 1];
  const resolvidas = rodadas.filter((r) => r.resultado !== null).length;
  const chave = `${visao.mao.numero}-${resolvidas}`;
  const [retida, setRetida] = useState<{ chave: string; indice: number; rodada: RodadaVisivel } | null>(null);
  const anterior = useRef(chave);

  useEffect(() => {
    if (anterior.current === chave) return;
    anterior.current = chave;
    const indice = rodadas.findLastIndex((r) => r.resultado !== null);
    if (indice < 0 || indice === rodadas.length - 1) return; // mão acabou: a rodada fica na mesa
    setRetida({ chave, indice, rodada: rodadas[indice] });
    const t = setTimeout(() => setRetida((r) => (r?.chave === chave ? null : r)), 1300);
    return () => clearTimeout(t);
  }, [chave, rodadas]);

  if (retida && retida.chave === chave && atual.jogadas.length === 0) return { indice: retida.indice, rodada: retida.rodada };
  return { indice: rodadas.length - 1, rodada: atual };
}

// ---------- componentes ----------

function AnelPrazo({ fracao }: { fracao: number }) {
  const cor = fracao < 0.25 ? 'var(--perigo)' : 'var(--cerveja)';
  return (
    <span
      className="cronometro-anel"
      style={{ background: `conic-gradient(${cor} ${fracao * 360}deg, transparent 0)`, mask: 'radial-gradient(circle, transparent 62%, #000 63%)', WebkitMask: 'radial-gradient(circle, transparent 62%, #000 63%)' }}
      aria-hidden="true"
    />
  );
}

function Assento({
  info,
  visao,
  referencia,
  expressao,
  balao,
  prazo,
  caiu,
  souEspectador,
}: {
  info: InfoAssento;
  visao: VisaoJogo;
  referencia: number;
  expressao?: Expressao;
  balao?: string;
  prazo: number | null;
  caiu: boolean;
  souEspectador: boolean;
}) {
  const n = visao.jogadores;
  const p = posicaoAssento(info.assento, referencia, n);
  const m = visao.mao;
  const vez =
    (visao.fase === 'jogando' && m.vez === info.assento) ||
    (visao.fase === 'aguardando_truco' && m.pedido && m.pedido.pediu !== info.assento % 2);
  const qtd = m.qtdCartas[info.assento];
  const avatar = info.membro?.avatar ?? avatarDoBot(info.nomeBot);
  const ehEu = visao.eu === info.assento;
  const grande = useMidia('(min-width: 768px) and (min-height: 700px)');
  const tamanho = grande ? (ehEu ? 56 : 68) : ehEu ? 40 : 48;
  return (
    <div className={`assento ${vez ? 'vez' : ''}`} style={{ left: `clamp(46px, ${p.x}%, calc(100% - 46px))`, top: `${p.y}%` }}>
      <AnimatePresence>
        {balao && (
          <motion.span className="balao" initial={{ opacity: 0, y: 8, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, x: '-50%' }} role="status">
            {balao}
          </motion.span>
        )}
      </AnimatePresence>
      <span className={`anel time-${info.assento % 2}`}>
        <Avatar avatar={avatar} expressao={expressao} tamanho={tamanho} titulo={info.nome} />
        {prazo !== null && <AnelPrazo fracao={prazo} />}
        {m.pe === info.assento && <span className="selo pe">Pé</span>}
        {caiu ? <span className="selo caiu">Caiu</span> : info.bot && <span className="selo bot">Bot</span>}
      </span>
      <span className="nome">{ehEu ? 'Você' : info.nome}</span>
      {!ehEu && qtd > 0 && (
        <span className="mini-cartas" aria-label={`${qtd} ${qtd === 1 ? 'carta' : 'cartas'}`} style={{ paddingLeft: 4 }}>
          {Array.from({ length: qtd }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      )}
      {souEspectador && info.bot && visao.fase !== 'fim_da_partida' && (
        <button className="botao pequeno" style={{ minHeight: 28, padding: '0 8px', fontSize: '0.75rem' }} onClick={() => pedir('sala:pedirCadeira', { assento: info.assento })}>
          Pedir cadeira
        </button>
      )}
    </div>
  );
}

function MinhaMao({ visao, versao, fracaoPrazo }: { visao: VisaoJogo; versao: number; fracaoPrazo: number | null }) {
  const [selecionada, setSelecionada] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const m = visao.mao;
  const acoes = visao.acoes;
  const podeJogar = !!acoes?.jogar && !enviando;
  const ferro = m.especial === 'ferro';

  useEffect(() => setSelecionada(null), [versao]);

  const jogar = async (posicao: number, encoberta = false) => {
    if (!podeJogar) return;
    setEnviando(true);
    await pedir('jogo:jogar', { posicao, encoberta, versao });
    setEnviando(false);
    setSelecionada(null);
  };

  const tocar = (i: number) => {
    if (!podeJogar) return;
    if (selecionada === i) void jogar(i);
    else setSelecionada(i);
  };

  let dica = '';
  if (podeJogar) dica = selecionada === null ? (ferro ? 'Mão de ferro: escolha uma carta às cegas' : 'Sua vez: toque numa carta') : 'Toque de novo para jogar';
  else if (visao.fase === 'jogando' && m.vez !== visao.eu) dica = '';

  return (
    <div className="area-mao">
      {fracaoPrazo !== null && podeJogar && (
        <div className="barra-prazo" role="progressbar" aria-label="Tempo para jogar" aria-valuenow={Math.round(fracaoPrazo * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${fracaoPrazo * 100}%`, background: fracaoPrazo < 0.25 ? 'var(--perigo)' : undefined }} />
        </div>
      )}
      <div className="dica-mao" aria-live="polite">
        {dica}
      </div>
      <div className="mao">
        <AnimatePresence mode="popLayout">
          {(m.minhasCartas ?? []).map((pos, i) => {
            if (!pos) return null;
            const carta = pos.carta;
            const id = carta ? chaveCarta(carta) : `oculta-${m.numero}-${i}`;
            const sel = selecionada === i;
            return (
              <motion.button
                key={`${m.numero}-${id}`}
                layoutId={carta ? `carta-${m.numero}-${id}` : undefined}
                className={`carta-mao ${podeJogar ? '' : 'inativa'}`}
                initial={{ y: -220, opacity: 0, rotate: -20, scale: 0.6 }}
                animate={{ y: sel ? -22 : 0, opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24, delay: m.rodadas.length === 1 && m.rodadas[0].jogadas.length === 0 ? i * 0.12 + 0.3 : 0 }}
                drag={podeJogar ? 'y' : false}
                dragSnapToOrigin
                dragConstraints={{ top: -200, bottom: 0 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y < -90) void jogar(i);
                }}
                onClick={() => tocar(i)}
                aria-pressed={sel}
                aria-disabled={!podeJogar}
                aria-label={carta ? `${carta.valor} de ${carta.naipe}${carta.valor === m.manilha ? ', manilha' : ''}${sel ? ', selecionada' : ''}` : `Carta oculta ${i + 1}`}
              >
                <Carta carta={carta} manilha={m.manilha} titulo="" />
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
      {selecionada !== null && podeJogar && (
        <div className="linha">
          <button className="botao primario pequeno" onClick={() => jogar(selecionada)}>
            Jogar
          </button>
          {acoes?.encobrir && (
            <button className="botao pequeno" onClick={() => jogar(selecionada, true)}>
              Jogar encoberta
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PainelDecisao({ visao, versao, infos, fracao }: { visao: VisaoJogo; versao: number; infos: InfoAssento[]; fracao: number | null }) {
  const m = visao.mao;
  const a = visao.acoes;
  const [enviando, setEnviando] = useState(false);
  const enviar = async (p: Promise<unknown>) => {
    setEnviando(true);
    await p;
    setEnviando(false);
  };
  const barra = fracao !== null && (
    <div className="barra-prazo" style={{ width: '100%' }}>
      <i style={{ width: `${fracao * 100}%`, background: fracao < 0.25 ? 'var(--perigo)' : undefined }} />
    </div>
  );

  if (visao.fase === 'aguardando_truco' && m.pedido && a?.responder) {
    const quem = infos[m.pedido.assento]?.nome ?? 'Adversário';
    const proximo = { 3: 'Seis', 6: 'Nove', 9: 'Doze' }[m.pedido.valor as 3 | 6 | 9];
    return (
      <motion.section className="placa painel-decisao" initial={{ y: 40, opacity: 0, x: '-50%' }} animate={{ y: 0, opacity: 1, x: '-50%' }} role="alertdialog" aria-label="Responder truco">
        <h2>
          {quem} pediu {GRITOS[m.pedido.valor]?.toLowerCase().replace('!', '')}. Valendo {m.pedido.valor}.
        </h2>
        {barra}
        <div className="botoes">
          <button className="botao primario" disabled={enviando} onClick={() => enviar(pedir('jogo:responder', { resposta: 'aceitar', versao }))}>
            Aceitar
          </button>
          <button className="botao" disabled={enviando} onClick={() => enviar(pedir('jogo:responder', { resposta: 'correr', versao }))}>
            Correr (eles levam {m.valor})
          </button>
          {a.aumentar && proximo && (
            <button className="botao truco" disabled={enviando} onClick={() => enviar(pedir('jogo:responder', { resposta: 'aumentar', versao }))}>
              {proximo}!
            </button>
          )}
        </div>
      </motion.section>
    );
  }

  if (visao.fase === 'mao_de_onze' && visao.eu !== null && m.timeOnze === visao.eu % 2) {
    const meuVoto = m.votosOnze.find((v) => v.assento === visao.eu)?.decisao;
    return (
      <motion.section className="placa painel-decisao" initial={{ y: 40, opacity: 0, x: '-50%' }} animate={{ y: 0, opacity: 1, x: '-50%' }} role="alertdialog" aria-label="Mão de onze">
        <h2>Mão de onze! Jogar vale 3; correr dá 1 ponto para eles.</h2>
        {m.cartasParceiros.map((p) => (
          <div key={p.assento} className="cartas-parceiro">
            <b>{infos[p.assento]?.nome}:</b>
            {p.cartas.map((c, i) => c && <Carta key={i} carta={c} manilha={m.manilha} />)}
            {m.votosOnze.find((v) => v.assento === p.assento)?.decisao && <span className="etiqueta">quer {m.votosOnze.find((v) => v.assento === p.assento)?.decisao}</span>}
          </div>
        ))}
        {barra}
        {a?.onze ? (
          <div className="botoes">
            <button className="botao primario" disabled={enviando} onClick={() => enviar(pedir('jogo:onze', { decisao: 'jogar', versao }))}>
              Jogar
            </button>
            <button className="botao" disabled={enviando} onClick={() => enviar(pedir('jogo:onze', { decisao: 'correr', versao }))}>
              Correr
            </button>
          </div>
        ) : (
          <p style={{ margin: 0, fontWeight: 800 }}>Você votou em {meuVoto}. Esperando o parceiro.</p>
        )}
      </motion.section>
    );
  }
  return null;
}

function Popover({ aberto, fechar, children, alinhar }: { aberto: boolean; fechar: () => void; children: React.ReactNode; alinhar: 'esquerda' | 'direita' }) {
  const ref = useFechaAoClicarFora(aberto, fechar);
  if (!aberto) return null;
  return (
    <div ref={ref} className="placa popover" data-lado={alinhar}>
      {children}
    </div>
  );
}

function MenuCriador({ sala, infos, aoFechar }: { sala: EstadoSalaMsg; infos: InfoAssento[]; aoFechar: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const outros = sala.membros.filter((m) => m.id !== sala.euId);
  return (
    <Dialogo titulo="Mesa" aoFechar={aoFechar}>
      {sala.pedidosCadeira.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <b>Pedidos de cadeira</b>
          {sala.pedidosCadeira.map((p) => {
            const quem = sala.membros.find((m) => m.id === p.membroId);
            return (
              <div key={p.id} className="linha" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ flex: 1 }}>
                  {quem?.apelido} quer a cadeira de {infos[p.assento]?.nome}
                </span>
                <button className="botao primario pequeno" onClick={() => pedir('sala:decidirCadeira', { pedidoId: p.id, aprovar: true })}>
                  Aprovar
                </button>
                <button className="botao pequeno" onClick={() => pedir('sala:decidirCadeira', { pedidoId: p.id, aprovar: false })}>
                  Recusar
                </button>
              </div>
            );
          })}
        </div>
      )}
      {outros.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <b>Expulsar alguém</b>
          <p style={{ margin: 0, fontSize: '0.9rem' }}>Quem sair da mesa é substituído pelo bot.</p>
          {outros.map((m) => (
            <div key={m.id} className="linha" style={{ alignItems: 'center' }}>
              <span style={{ flex: 1 }}>{m.apelido}</span>
              <button className="botao perigo pequeno" onClick={() => pedir('sala:expulsar', { membroId: m.id })}>
                Expulsar
              </button>
            </div>
          ))}
        </div>
      )}
      {confirmar ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <b>Encerrar a partida agora? Ninguém ganha e todos voltam ao lobby.</b>
          <div className="acoes">
            <button className="botao fantasma" onClick={() => setConfirmar(false)}>
              Continuar jogando
            </button>
            <button className="botao perigo" onClick={() => pedir('sala:encerrarPartida', {}).then(aoFechar)}>
              Encerrar partida
            </button>
          </div>
        </div>
      ) : (
        <div className="acoes">
          <button className="botao perigo" onClick={() => setConfirmar(true)}>
            Encerrar partida
          </button>
          <button className="botao" onClick={aoFechar}>
            Fechar
          </button>
        </div>
      )}
    </Dialogo>
  );
}

function Confete() {
  const pecas = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        i,
        x: Math.random() * 100,
        atraso: Math.random() * 0.8,
        dur: 1.8 + Math.random() * 1.4,
        cor: ['#f2b632', '#b3261e', '#6fa3e6', '#fbf3e0', '#1f5b3a'][i % 5],
        giro: Math.random() * 720 - 360,
      })),
    [],
  );
  return (
    <div className="confete" aria-hidden="true">
      {pecas.map((p) => (
        <motion.i
          key={p.i}
          style={{ left: `${p.x}%`, background: p.cor }}
          initial={{ y: -20, rotate: 0 }}
          animate={{ y: '110vh', rotate: p.giro }}
          transition={{ duration: p.dur, delay: p.atraso, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}

function TelaFim({ sala, visao, infos }: { sala: EstadoSalaMsg; visao: VisaoJogo; infos: InfoAssento[] }) {
  const [confete, setConfete] = useState(true);
  const reduzido = useReducedMotion();
  const meuTime = visao.eu === null ? null : ((visao.eu % 2) as 0 | 1);
  const venceu = visao.vencedor;
  const souCriador = sala.euId === sala.criadorId;
  const ganhamos = meuTime !== null && venceu === meuTime;
  const nomes = infos.filter((i) => i.assento % 2 === venceu).map((i) => i.nome);
  // Bots postos no lobby contam; os que só cobrem quem caiu ou saiu, não.
  const completa = sala.assentos.every(
    (a) => a.nomeBot || (a.membroId && !a.bot && sala.membros.find((m) => m.id === a.membroId)?.conectado),
  );
  useEffect(() => {
    const t = setTimeout(() => setConfete(false), 3200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="tela-fim" onClick={() => setConfete(false)}>
      {confete && !reduzido && venceu !== null && (meuTime === null || ganhamos) && <Confete />}
      <motion.div className="placa" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} role="dialog" aria-label="Fim da partida">
        <h2>{meuTime === null ? `${nomeTime(venceu ?? 0, null)} venceu!` : ganhamos ? 'Vocês venceram!' : 'Não foi dessa vez'}</h2>
        <p style={{ margin: 0, fontWeight: 800 }}>{nomes.join(', ')}</p>
        <div className="lousa giz" style={{ padding: 12, fontFamily: 'var(--fonte-letreiro)', fontSize: '1.6rem' }}>
          <span style={{ color: 'var(--time-0)' }}>{visao.placar[0]}</span> × <span style={{ color: 'var(--time-1)' }}>{visao.placar[1]}</span>
        </div>
        {souCriador ? (
          <div className="acoes" style={{ justifyContent: 'center' }}>
            <button className="botao primario" disabled={!completa} onClick={() => pedir('sala:revanche', {})}>
              Revanche
            </button>
            <button className="botao" onClick={() => pedir('sala:lobby', {})}>
              Voltar ao lobby
            </button>
          </div>
        ) : (
          <p style={{ margin: 0, fontWeight: 800 }}>Esperando o criador escolher revanche ou lobby.</p>
        )}
        {souCriador && !completa && <p style={{ margin: 0, fontSize: '0.9rem' }}>Revanche precisa de todos conectados na mesa.</p>}
        <button className="botao fantasma pequeno" onClick={sair}>
          Sair da sala
        </button>
      </motion.div>
    </div>
  );
}

function RodadasDialog({ visao, infos, aoFechar }: { visao: VisaoJogo; infos: InfoAssento[]; aoFechar: () => void }) {
  const m = visao.mao;
  const meuTime = visao.eu === null ? null : ((visao.eu % 2) as 0 | 1);
  const feitas = m.rodadas.filter((r) => r.jogadas.length > 0);
  return (
    <Dialogo titulo={`Mão ${m.numero}`} aoFechar={aoFechar}>
      <div className="linha" style={{ alignItems: 'center' }}>
        <span>Vira:</span>
        <Carta carta={m.vira} className="" />
        <span>
          Manilha: <b>{m.manilha}</b> (zap = {m.manilha} de paus, {NOME_MANILHA.copas.toLowerCase()} = {m.manilha} de copas)
        </span>
      </div>
      <div className="rodadas-anteriores">
        {feitas.length === 0 && <p style={{ margin: 0 }}>Ninguém jogou ainda.</p>}
        {feitas.map((r, i) => (
          <div key={i} className="linha-rodada">
            <b style={{ minWidth: 70 }}>{i + 1}ª rodada</b>
            {r.jogadas.map((j) => (
              <span key={j.assento} title={infos[j.assento]?.nome} style={{ display: 'grid', justifyItems: 'center', fontSize: '0.7rem' }}>
                <Carta carta={j.carta} manilha={m.manilha} />
                {infos[j.assento]?.nome.slice(0, 8)}
              </span>
            ))}
            <span className="etiqueta">{r.resultado === null ? 'em jogo' : r.resultado === 'empate' ? 'empate' : nomeTime(r.resultado, meuTime)}</span>
          </div>
        ))}
      </div>
      <div className="acoes">
        <button className="botao" onClick={aoFechar}>
          Fechar
        </button>
      </div>
    </Dialogo>
  );
}

// ---------- tela ----------

export function Mesa() {
  const sala = useEstado((e) => e.sala)!;
  const jogo = useEstado((e) => e.jogo);
  const jogoEm = useEstado((e) => e.jogoEm);
  const naoLidas = useEstado((e) => e.naoLidas);
  const { grito, expressoes, baloes, embaralhando, tremor } = useEfeitos(sala);
  const [chat, setChat] = useState(false);
  const [sinais, setSinais] = useState(false);
  const [reacoes, setReacoes] = useState(false);
  const [menu, setMenu] = useState(false);
  const [rodadas, setRodadas] = useState(false);
  const [mudo, setMudo] = useState(estaMudo());
  const salaEm = useMemo(() => performance.now(), [sala]);

  const restante = useRestante(jogo?.prazo?.restanteMs ?? null, jogoEm);
  const fracao = jogo?.prazo && restante !== null ? restante / (jogo.prazo.totalMs + 0.0001) : null;

  // som de "sua vez"
  const minhaVez = !!jogo?.visao.acoes && (jogo.visao.acoes.jogar || jogo.visao.acoes.responder || jogo.visao.acoes.onze);
  const vezAnterior = useRef(false);
  useEffect(() => {
    if (minhaVez && !vezAnterior.current) som.suaVez();
    vezAnterior.current = minhaVez;
  }, [minhaVez]);

  const fecharSinais = useCallback(() => setSinais(false), []);
  const fecharReacoes = useCallback(() => setReacoes(false), []);

  if (!jogo) {
    return (
      <main className="tela-mesa" style={{ placeItems: 'center' }}>
        <p>Preparando a mesa…</p>
      </main>
    );
  }

  const visao = jogo.visao;
  const m = visao.mao;
  const n = visao.jogadores;
  const referencia = visao.eu ?? 0;
  const infos = infoAssentos(sala);
  const souCriador = sala.euId === sala.criadorId;
  const souEspectador = visao.eu === null;
  // Sinal para bot não serve para nada: o botão só aparece com parceiro de carne e osso.
  const temParceiroHumano = !souEspectador && infos.some((i) => i.assento !== visao.eu && i.assento % 2 === visao.eu! % 2 && !i.bot);
  const pausa = sala.pausa;
  const pausaRestante = pausa.length ? Math.max(...pausa.map((p) => p.restanteMs)) : null;

  return (
    <motion.main className="tela-mesa" animate={tremor}>
      <div className="barra-topo">
        <Lousa visao={visao} aoVerRodadas={() => setRodadas(true)} />
        <div style={{ display: 'grid', gap: 6 }}>
          <button
            className="icone-botao"
            onClick={() => setMudo(alternarMudo())}
            aria-label={mudo ? 'Ligar som' : 'Desligar som'}
            aria-pressed={mudo}
          >
            {mudo ? '🔇' : '🔊'}
          </button>
          {souCriador ? (
            <button className="icone-botao" onClick={() => setMenu(true)} aria-label="Opções da mesa">
              ⋯{sala.pedidosCadeira.length > 0 && <span className="contador">{sala.pedidosCadeira.length}</span>}
            </button>
          ) : (
            <button className="icone-botao" onClick={sair} aria-label="Sair da sala">
              ⏏
            </button>
          )}
        </div>
      </div>

      <div className="mesa">
        <div className="toalha" />

        {/* vira */}
        <div className="vira" style={{ left: '50%', top: '50%' }}>
          <motion.div key={m.numero} initial={{ rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.9, duration: 0.4 }}>
            <Carta carta={m.vira} titulo={`Vira: ${m.vira.valor} de ${m.vira.naipe}. Manilha: ${m.manilha}`} />
          </motion.div>
          <span className="vira-rotulo">Manilha {m.manilha}</span>
        </div>

        {/* monte embaralhando */}
        <AnimatePresence>
          {embaralhando > 0 && (
            <motion.div key={embaralhando} className="monte" initial={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  style={{ position: 'absolute', width: '100%' }}
                  animate={{ x: [0, (i - 1) * 26, 0, (1 - i) * 18, 0], rotate: [0, (i - 1) * 12, 0] }}
                  transition={{ duration: 0.8 }}
                >
                  <Carta carta={null} titulo="" />
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <JogadasNaMesa visao={visao} referencia={referencia} />

        {infos.map((info) => {
          const caiu = pausa.some((p) => p.assento === info.assento);
          const temPrazo = jogo.prazo?.assentos.includes(info.assento) && fracao !== null;
          return (
            <Assento
              key={info.assento}
              info={info}
              visao={visao}
              referencia={referencia}
              expressao={expressoes[info.membro?.id ?? `bot-${info.assento}`]}
              balao={info.membro ? baloes[info.membro.id]?.texto : undefined}
              prazo={temPrazo ? fracao : null}
              caiu={caiu}
              souEspectador={souEspectador}
            />
          );
        })}

        <FaixaMesa visao={visao} infos={infos} pausa={pausa} pausaRestante={pausaRestante} salaEm={salaEm} />

        <AnimatePresence>
          {grito && (
            <motion.div key={grito.id} className={`grito ${grito.menor ? 'menor' : ''}`} initial={{ scale: 0.3, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: -4 }} exit={{ opacity: 0, scale: 1.3 }} role="status">
              <span>{grito.texto}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <PainelDecisao visao={visao} versao={jogo.versao} infos={infos} fracao={fracao} />
      </div>

      {souEspectador ? (
        <div className="area-mao">
          <p className="dica-mao">Você está assistindo. Quando a partida acabar, dá para sentar no lobby.</p>
        </div>
      ) : (
        <MinhaMao visao={visao} versao={jogo.versao} fracaoPrazo={fracao} />
      )}

      <div className="barra-acoes">
        <div style={{ position: 'relative' }}>
          <button className="icone-botao" onClick={() => setReacoes((v) => !v)} aria-label="Reações" aria-expanded={reacoes}>
            😄
          </button>
          <Popover aberto={reacoes} fechar={fecharReacoes} alinhar="esquerda">
            <div className="grade-opcoes">
              {REACOES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    void pedir('reacao:enviar', { reacao: r.id });
                    setReacoes(false);
                  }}
                >
                  {r.texto}
                </button>
              ))}
            </div>
          </Popover>
        </div>
        <div className="centro">
          {visao.acoes?.truco && (
            <button className="botao truco" onClick={() => pedir('jogo:truco', { versao: jogo.versao })}>
              {GRITOS[{ 1: 3, 3: 6, 6: 9, 9: 12 }[m.valor as 1 | 3 | 6 | 9]]?.replace('!', '') ?? 'Truco'}!
            </button>
          )}
          {n > 2 && temParceiroHumano && m.especial !== 'ferro' && visao.fase !== 'fim_da_partida' && (
            <div style={{ position: 'relative' }}>
              <button className="botao fantasma" onClick={() => setSinais((v) => !v)} aria-expanded={sinais}>
                Sinais
              </button>
              <Popover aberto={sinais} fechar={fecharSinais} alinhar="esquerda">
                <p style={{ margin: '0 0 8px', fontWeight: 800, fontSize: '0.9rem' }}>Só seu parceiro vê.</p>
                <div className="grade-opcoes">
                  {SINAIS.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        void pedir('sinal:enviar', { sinal: s.id });
                        setSinais(false);
                      }}
                    >
                      {s.nome}
                      <small>{s.gesto}</small>
                    </button>
                  ))}
                </div>
              </Popover>
            </div>
          )}
        </div>
        <button className="icone-botao" onClick={() => setChat(true)} aria-label={`Conversa${naoLidas ? `, ${naoLidas} novas` : ''}`}>
          💬{naoLidas > 0 && <span className="contador">{naoLidas}</span>}
        </button>
      </div>

      {chat && <Chat gaveta aoFechar={() => setChat(false)} />}
      {menu && <MenuCriador sala={sala} infos={infos} aoFechar={() => setMenu(false)} />}
      {rodadas && <RodadasDialog visao={visao} infos={infos} aoFechar={() => setRodadas(false)} />}
      {sala.estado === 'fim' && <TelaFim sala={sala} visao={visao} infos={infos} />}
    </motion.main>
  );
}

function JogadasNaMesa({ visao, referencia }: { visao: VisaoJogo; referencia: number }) {
  const n = visao.jogadores;
  const m = visao.mao;
  const { indice, rodada } = useRodadaExibida(visao);
  const destino = rodada.destaque !== null ? posicaoAssento(rodada.destaque, referencia, n) : { x: 50, y: 50 };
  return (
    <AnimatePresence>
      {rodada.jogadas.map((j, ordem) => {
        const alvo = posicaoJogada(j.assento, referencia, n);
        const origem = posicaoAssento(j.assento, referencia, n);
        const minha = j.assento === visao.eu && j.carta && !j.encoberta;
        const destaque = rodada.resultado !== null && rodada.destaque === j.assento && rodada.resultado !== 'empate';
        return (
          <motion.div
            key={`${m.numero}-${indice}-${j.assento}`}
            layoutId={minha ? `carta-${m.numero}-${chaveCarta(j.carta!)}` : undefined}
            className={`jogada ${destaque ? 'destaque' : ''}`}
            style={{ zIndex: 3 + ordem }}
            initial={minha ? false : { left: `${origem.x}%`, top: `${origem.y}%`, scale: 0.4, opacity: 0, rotate: 0 }}
            animate={{ left: `${alvo.x}%`, top: `${alvo.y}%`, scale: destaque ? 1.12 : 1, opacity: 1, rotate: ((j.assento * 37) % 14) - 7 }}
            exit={{ left: `${destino.x}%`, top: `${destino.y}%`, scale: 0.3, opacity: 0, transition: { duration: 0.45 } }}
            transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          >
            <Carta carta={j.encoberta && !j.carta ? null : j.encoberta ? null : j.carta} manilha={m.manilha} titulo={j.encoberta ? 'Carta encoberta' : undefined} />
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}

function FaixaMesa({
  visao,
  infos,
  pausa,
  pausaRestante,
  salaEm,
}: {
  visao: VisaoJogo;
  infos: InfoAssento[];
  pausa: EstadoSalaMsg['pausa'];
  pausaRestante: number | null;
  salaEm: number;
}) {
  const restante = useRestante(pausaRestante, salaEm);
  const m = visao.mao;
  const meuTime = visao.eu === null ? null : ((visao.eu % 2) as 0 | 1);
  let texto: string | null = null;

  if (pausa.length > 0) {
    const nomes = pausa.map((p) => infos[p.assento]?.nome).join(' e ');
    texto = `${nomes} caiu. O bot assume em ${Math.ceil((restante ?? 0) / 1000)}s se não voltar.`;
  } else if (visao.fase === 'fim_da_mao' && m.resultado) {
    const r = m.resultado;
    if (r.vencedor === null) texto = 'Empatou tudo. Ninguém marca.';
    else {
      const quem = nomeTime(r.vencedor, meuTime);
      const verbo = meuTime === null ? 'fez' : r.vencedor === meuTime ? 'fizemos' : 'fizeram';
      const motivo = r.motivo === 'correu' ? ' (correram)' : r.motivo === 'onze_correu' ? ' (correram da mão de onze)' : '';
      texto = `${quem} ${verbo} ${r.pontos} ${r.pontos === 1 ? 'ponto' : 'pontos'}${motivo}`;
    }
  } else if (visao.fase === 'aguardando_truco' && m.pedido && !visao.acoes?.responder) {
    texto = meuTime === m.pedido.pediu ? 'Esperando a resposta…' : `Seu time está decidindo o ${GRITOS[m.pedido.valor]?.toLowerCase().replace('!', '')}…`;
  } else if (visao.fase === 'mao_de_onze' && (meuTime === null || m.timeOnze !== meuTime)) {
    texto = 'Mão de onze: eles estão decidindo se jogam.';
  } else if (m.especial === 'ferro' && m.rodadas[0].jogadas.length === 0 && visao.fase === 'jogando') {
    texto = 'Mão de ferro! Ninguém vê as próprias cartas.';
  }

  return (
    <AnimatePresence>
      {texto && (
        <motion.div key={texto.slice(0, 18)} className="placa faixa-mesa" initial={{ opacity: 0, scale: 0.9, x: '-50%', y: '-50%' }} animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }} exit={{ opacity: 0 }} role="status" style={{ top: '62%' }}>
          {texto}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
