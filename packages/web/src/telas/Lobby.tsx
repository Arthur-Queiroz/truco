import type { EstadoSalaMsg, MembroPublico } from '@truco/shared';
import { useState } from 'react';
import { Avatar, avatarDoBot } from '../arte/Avatar';
import { AJUDA_BARALHO, Chat, Segmentado, useFechaAoClicarFora, useMidia } from '../comum';
import { posicaoAssento } from '../layout';
import { pedir, sair, toast, useEstado } from '../net';

function MenuMembro({ sala, membro, aoFechar }: { sala: EstadoSalaMsg; membro: MembroPublico; aoFechar: () => void }) {
  const ref = useFechaAoClicarFora(true, aoFechar);
  const eu = membro.id === sala.euId;
  const agir = async (p: Promise<unknown>) => {
    await p;
    aoFechar();
  };
  return (
    <div className="menu" ref={ref} role="menu" style={{ top: '100%', left: '50%', transform: 'translateX(-50%)' }}>
      {sala.assentos.map((a, i) =>
        a.membroId === membro.id ? null : (
          <button key={i} role="menuitem" onClick={() => agir(pedir('sala:mover', { membroId: membro.id, assento: i }))}>
            {a.membroId ? `Trocar com a cadeira ${i + 1}` : `Mover para a cadeira ${i + 1}`}
          </button>
        ),
      )}
      {membro.assento !== null && (
        <button role="menuitem" onClick={() => agir(pedir('sala:mover', { membroId: membro.id, assento: null }))}>
          Mandar para a plateia
        </button>
      )}
      {!eu && (
        <button role="menuitem" style={{ color: 'var(--perigo)' }} onClick={() => agir(pedir('sala:expulsar', { membroId: membro.id }))}>
          Expulsar {membro.apelido}
        </button>
      )}
    </div>
  );
}

function Pessoa({ sala, membro, souCriador, tamanho = 64 }: { sala: EstadoSalaMsg; membro: MembroPublico; souCriador: boolean; tamanho?: number }) {
  const [menu, setMenu] = useState(false);
  const time = membro.assento === null ? null : membro.assento % 2;
  const conteudo = (
    <>
      <span className={`anel ${time === null ? '' : `time-${time}`} ${membro.conectado ? '' : 'desconectado'}`}>
        <Avatar avatar={membro.avatar} tamanho={tamanho} titulo={membro.apelido} />
      </span>
      <span className="nome">
        {membro.apelido}
        {membro.id === sala.criadorId && ' ★'}
      </span>
    </>
  );
  return (
    <div style={{ position: 'relative', display: 'grid', justifyItems: 'center', gap: 4 }}>
      {souCriador ? (
        <button
          style={{ background: 'none', border: 0, padding: 0, display: 'grid', justifyItems: 'center', gap: 4, cursor: 'pointer' }}
          onClick={() => setMenu(true)}
          aria-haspopup="menu"
          aria-label={`Opções para ${membro.apelido}`}
        >
          {conteudo}
        </button>
      ) : (
        conteudo
      )}
      {menu && <MenuMembro sala={sala} membro={membro} aoFechar={() => setMenu(false)} />}
    </div>
  );
}

function CadeiraBot({ nome, assento, souCriador }: { nome: string; assento: number; souCriador: boolean }) {
  const [menu, setMenu] = useState(false);
  const fechar = () => setMenu(false);
  const ref = useFechaAoClicarFora(menu, fechar);
  const time = assento % 2;
  return (
    <div style={{ position: 'relative', display: 'grid', justifyItems: 'center', gap: 4 }}>
      <button
        style={{ background: 'none', border: 0, padding: 0, display: 'grid', justifyItems: 'center', gap: 4, cursor: 'pointer' }}
        onClick={() => setMenu(true)}
        aria-haspopup="menu"
        aria-label={`Opções para o bot ${nome}`}
      >
        <span className={`anel time-${time}`} style={{ position: 'relative' }}>
          <Avatar avatar={avatarDoBot(nome)} tamanho={64} titulo={`${nome} (bot)`} />
          <span className="selo bot">Bot</span>
        </span>
        <span className="nome">{nome}</span>
      </button>
      {menu && (
        <div className="menu" ref={ref} role="menu" style={{ top: '100%', left: '50%', transform: 'translateX(-50%)' }}>
          <button role="menuitem" onClick={() => pedir('sala:sentar', { assento }).then(fechar)}>
            Sentar no lugar do bot
          </button>
          {souCriador && (
            <button role="menuitem" style={{ color: 'var(--perigo)' }} onClick={() => pedir('sala:bot', { assento, bot: false }).then(fechar)}>
              Tirar o bot
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Lobby() {
  const sala = useEstado((e) => e.sala)!;
  const [chatAberto, setChatAberto] = useState(false);
  const largo = useMidia('(min-width: 900px)');
  const souCriador = sala.euId === sala.criadorId;
  const eu = sala.membros.find((m) => m.id === sala.euId);
  const n = sala.assentos.length;
  const referencia = eu?.assento ?? 0;
  const criador = sala.membros.find((m) => m.id === sala.criadorId);
  const plateia = sala.membros.filter((m) => m.assento === null);
  const link = `${location.origin}/s/${sala.codigo}`;

  const faltam = sala.assentos.filter((a) => !a.membroId && !a.bot).length;
  const caidos = sala.assentos.filter((a) => a.membroId && !sala.membros.find((m) => m.id === a.membroId)?.conectado).length;
  const soBots = sala.assentos.every((a) => !a.membroId);
  const motivo =
    faltam > 0
      ? faltam === 1
        ? 'Falta 1 jogador na mesa'
        : `Faltam ${faltam} jogadores na mesa`
      : caidos > 0
        ? 'Tem gente desconectada na mesa'
        : soBots
          ? 'Sente na mesa para jogar com os bots'
          : null;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copiado.');
    } catch {
      toast(link);
    }
  };
  const compartilhar = async () => {
    try {
      await navigator.share({ title: `Truco: ${sala.config.nome}`, text: 'Bora jogar truco?', url: link });
    } catch {
      /* cancelado */
    }
  };

  const config = sala.config;
  const mudar = (p: Partial<typeof config>) => pedir('sala:configurar', p);

  return (
    <main className="lobby">
      <div className="topo">
        <button className="botao fantasma pequeno" onClick={sair}>
          Sair
        </button>
        <h1>{config.nome}</h1>
        <button className="botao fantasma pequeno" onClick={() => setChatAberto((v) => !v)} aria-expanded={chatAberto}>
          Conversa
        </button>
      </div>

      <section className="placa convite" aria-label="Convite">
        <div className="linha" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 800 }}>Código da sala</span>
          <span className="codigo-grande">{sala.codigo}</span>
        </div>
        <div className="linha" style={{ flexWrap: 'wrap' }}>
          <input className="campo" readOnly value={link} aria-label="Link de convite" onFocus={(e) => e.target.select()} style={{ minWidth: 0 }} />
          <button className="botao" onClick={copiar}>
            Copiar link
          </button>
          {'share' in navigator && (
            <button className="botao" onClick={compartilhar}>
              Compartilhar
            </button>
          )}
        </div>
      </section>

      <div className="lobby-colunas">
        <div style={{ display: 'grid', gap: 16 }}>
          <section className="placa" aria-label="Mesa">
            <div className="linha" style={{ alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
              <div className="legenda-times" style={{ flex: 1 }}>
                <span className="t0">Time 1</span>
                <span className="t1">Time 2</span>
              </div>
              {souCriador && (
                <button className="botao pequeno" onClick={() => pedir('sala:embaralhar', {})}>
                  Embaralhar times
                </button>
              )}
            </div>
            <div className="mesa-lobby">
              <div className="toalha" />
              {sala.assentos.map((a, i) => {
                const p = posicaoAssento(i, referencia, n);
                const membro = sala.membros.find((m) => m.id === a.membroId);
                return (
                  <div key={i} className="cadeira" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                    {membro ? (
                      <Pessoa sala={sala} membro={membro} souCriador={souCriador} />
                    ) : a.bot ? (
                      <CadeiraBot nome={a.nomeBot ?? 'Bot'} assento={i} souCriador={souCriador} />
                    ) : (
                      <>
                        <button
                          className="cadeira-vazia"
                          style={{ borderColor: i % 2 === 0 ? 'var(--time-0)' : 'var(--time-1)' }}
                          onClick={() => pedir('sala:sentar', { assento: i })}
                          aria-label={`Sentar na cadeira ${i + 1}, time ${(i % 2) + 1}`}
                        >
                          Sentar
                        </button>
                        {souCriador && (
                          <button
                            className="botao pequeno botao-bot"
                            onClick={() => pedir('sala:bot', { assento: i, bot: true })}
                            aria-label={`Pôr um bot na cadeira ${i + 1}, time ${(i % 2) + 1}`}
                          >
                            + Bot
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: 12 }}>
              <h2 style={{ fontSize: '1rem', margin: '0 0 8px' }}>Plateia</h2>
              {plateia.length === 0 ? (
                <p style={{ margin: 0, opacity: 0.8 }}>Todo mundo está sentado.</p>
              ) : (
                <div className="plateia">
                  {plateia.map((m) => (
                    <Pessoa key={m.id} sala={sala} membro={m} souCriador={souCriador} tamanho={40} />
                  ))}
                </div>
              )}
              {eu?.assento !== null && eu?.assento !== undefined && (
                <button className="botao fantasma pequeno" style={{ marginTop: 10 }} onClick={() => pedir('sala:sentar', { assento: null })}>
                  Levantar da mesa
                </button>
              )}
            </div>
          </section>

          <section className="placa" style={{ display: 'grid', gap: 12 }} aria-label="Regras da sala">
            <Segmentado
              rotulo="Formato"
              valor={config.formato}
              desabilitado={!souCriador}
              aoMudar={(formato) => mudar({ formato })}
              opcoes={[
                { valor: '1x1', texto: '1x1' },
                { valor: '2x2', texto: '2x2' },
                { valor: '3x3', texto: '3x3' },
              ]}
            />
            <Segmentado
              rotulo="Baralho"
              ajuda={AJUDA_BARALHO}
              valor={config.baralho}
              desabilitado={!souCriador}
              aoMudar={(baralho) => mudar({ baralho })}
              opcoes={[
                { valor: 'sujo', texto: 'Sujo (40)' },
                { valor: 'limpo', texto: 'Limpo (24)' },
              ]}
            />
            <Segmentado
              rotulo="Quem acha a sala"
              valor={config.visibilidade}
              desabilitado={!souCriador}
              aoMudar={(visibilidade) => mudar({ visibilidade })}
              opcoes={[
                { valor: 'publica', texto: 'Aparece na lista' },
                { valor: 'privada', texto: 'Só com o link' },
              ]}
            />
            <label className="alternar">
              Tempo limite para jogar (30s)
              <input type="checkbox" checked={config.tempo} disabled={!souCriador} onChange={(e) => mudar({ tempo: e.target.checked })} />
            </label>
          </section>

          {souCriador ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <button className="botao primario" style={{ minHeight: 56, fontSize: '1.15rem' }} disabled={!!motivo} onClick={() => pedir('sala:iniciar', {})}>
                Começar partida
              </button>
              {motivo && <p style={{ margin: 0, textAlign: 'center', fontWeight: 800 }}>{motivo}</p>}
            </div>
          ) : (
            <p className="placa" style={{ margin: 0, textAlign: 'center', fontWeight: 800 }}>
              {motivo ? `${motivo}. ` : ''}
              {criador ? `${criador.apelido} começa a partida quando a mesa estiver completa.` : 'Esperando o criador.'}
            </p>
          )}
        </div>

        {(chatAberto || largo) && <Chat aoFechar={largo ? undefined : () => setChatAberto(false)} />}
      </div>
    </main>
  );
}
