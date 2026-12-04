import type { Carta as TCarta } from '@truco/engine';
import type { ConfigSala, Perfil } from '@truco/shared';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Carta } from '../arte/Carta';
import { AJUDA_BARALHO, Dialogo, EditorAvatar, Segmentado } from '../comum';
import { avatarAleatorio, perfilSalvo, salvarPerfil } from '../local';
import { criarSala, entrarNaSala, limparAviso, usarEstaAba, navegar, toast, useEstado } from '../net';

const LEQUE: TCarta[] = [
  { valor: '4', naipe: 'ouros' },
  { valor: '4', naipe: 'espadas' },
  { valor: '4', naipe: 'copas' },
  { valor: '4', naipe: 'paus' },
];

function apelidoValido(a: string) {
  const t = a.trim();
  return t.length >= 2 && t.length <= 16;
}

export function Home() {
  const rota = useEstado((e) => e.rota);
  const salas = useEstado((e) => e.salas);
  const aviso = useEstado((e) => e.aviso);
  const entrando = useEstado((e) => e.entrando);
  const conectado = useEstado((e) => e.conectado);
  const desligado = useEstado((e) => e.desligado);
  const salvo = useMemo(() => perfilSalvo(), []);
  const [apelido, setApelido] = useState(salvo?.apelido ?? '');
  const [avatar, setAvatar] = useState(salvo?.avatar ?? avatarAleatorio());
  const [codigo, setCodigo] = useState('');
  const [busca, setBusca] = useState('');
  const [criando, setCriando] = useState(false);
  const convite = rota.tipo === 'sala' ? rota.codigo : null;

  const perfil = (): Perfil | null => {
    if (!apelidoValido(apelido)) {
      toast('Escolha um apelido de 2 a 16 letras.');
      document.getElementById('apelido')?.focus();
      return null;
    }
    const p = { apelido: apelido.trim(), avatar };
    salvarPerfil(p);
    return p;
  };

  const entrar = (c: string) => {
    if (!perfil()) return;
    limparAviso();
    navegar({ tipo: 'sala', codigo: c.toUpperCase() });
    void entrarNaSala(c.toUpperCase());
  };

  const filtradas = salas.filter((s) => {
    const b = busca.trim().toLowerCase();
    return !b || s.nome.toLowerCase().includes(b) || s.codigo.toLowerCase().includes(b);
  });

  return (
    <main className="home">
      <header className="hero">
        <div>
          <h1 className="letreiro">Truco</h1>
          <p>Paulista, com vira e manilha. Monte a mesa, mande o link e chame a turma.</p>
        </div>
        <div className="leque" aria-hidden="true">
          {LEQUE.map((c, i) => (
            <motion.div
              key={c.naipe}
              style={{ position: 'absolute', inset: 0 }}
              initial={{ rotate: 0, y: 30, opacity: 0 }}
              animate={{ rotate: -27 + i * 18, y: 0, opacity: 1 }}
              transition={{ delay: 0.15 + i * 0.12, type: 'spring', stiffness: 160, damping: 16 }}
            >
              <Carta carta={c} manilha="4" />
            </motion.div>
          ))}
        </div>
      </header>

      {aviso && (
        <div className="aviso" role="alert">
          <span>{aviso}</span>
          {desligado ? (
            <button className="botao pequeno" onClick={usarEstaAba}>
              Jogar nesta aba
            </button>
          ) : (
            <button className="botao pequeno" onClick={limparAviso}>
              Entendi
            </button>
          )}
        </div>
      )}

      <div className="home-colunas">
        <section className="placa perfil" aria-label="Seu perfil">
          <div>
            <label className="rotulo" htmlFor="apelido">
              Seu apelido
            </label>
            <input
              id="apelido"
              className="campo"
              value={apelido}
              maxLength={16}
              placeholder="Como a mesa te chama"
              onChange={(e) => setApelido(e.target.value)}
              autoComplete="nickname"
            />
          </div>
          <EditorAvatar avatar={avatar} aoMudar={setAvatar} />

          {convite ? (
            <>
              <button className="botao primario" disabled={entrando || !conectado} onClick={() => entrar(convite)}>
                {entrando ? 'Entrando…' : `Entrar na sala ${convite}`}
              </button>
              <button
                className="botao fantasma"
                onClick={() => {
                  limparAviso();
                  navegar({ tipo: 'home' });
                }}
              >
                Ver outras salas
              </button>
            </>
          ) : (
            <>
              <button className="botao primario" disabled={!conectado} onClick={() => perfil() && setCriando(true)}>
                Criar sala
              </button>
              <form
                className="linha"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (codigo.trim().length !== 5) return toast('O código tem 5 letras e números.');
                  entrar(codigo.trim());
                }}
              >
                <input
                  className="campo"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                  maxLength={5}
                  placeholder="Código"
                  aria-label="Código da sala"
                  style={{ letterSpacing: '0.12em', textTransform: 'uppercase' }}
                />
                <button className="botao" type="submit" disabled={!conectado}>
                  Entrar
                </button>
              </form>
            </>
          )}
        </section>

        <section className="placa" aria-label="Salas abertas">
          <div className="linha" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, flex: '1 0 auto', fontSize: '1.25rem' }}>Mesas abertas</h2>
            <input
              className="campo"
              style={{ flex: '1 1 180px', maxWidth: 280 }}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome ou código"
              aria-label="Buscar sala"
            />
          </div>
          <div className="lista-salas">
            {filtradas.length === 0 && (
              <p className="vazio">
                {salas.length === 0
                  ? 'Nenhuma mesa pública aberta agora. Crie uma e mande o link para a turma.'
                  : 'Nenhuma mesa com esse nome ou código.'}
              </p>
            )}
            {filtradas.map((s) => (
              <div className="sala-item" key={s.codigo}>
                <h3>{s.nome}</h3>
                <button className="botao pequeno" onClick={() => entrar(s.codigo)} aria-label={`Entrar na sala ${s.nome}`}>
                  {s.estado === 'lobby' && s.ocupacao < s.capacidade ? 'Entrar' : 'Assistir'}
                </button>
                <div className="detalhes">
                  <span>{s.formato}</span>
                  <span>Baralho {s.baralho}</span>
                  <span>
                    {s.ocupacao}/{s.capacidade} na mesa
                  </span>
                  <span className={`etiqueta ${s.estado === 'lobby' ? '' : 'jogando'}`}>{s.estado === 'lobby' ? 'Esperando' : 'Jogando'}</span>
                  <span style={{ letterSpacing: '0.08em' }}>{s.codigo}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {criando && <CriarSala apelido={apelido.trim()} aoFechar={() => setCriando(false)} aoCriar={async (config) => {
        const p = perfil();
        if (!p) return;
        const r = await criarSala(p, config);
        if (r.ok) setCriando(false);
      }} />}
    </main>
  );
}

function CriarSala({ apelido, aoFechar, aoCriar }: { apelido: string; aoFechar: () => void; aoCriar: (c: Omit<ConfigSala, 'nome'> & { nome?: string }) => Promise<void> }) {
  const [nome, setNome] = useState('');
  const [formato, setFormato] = useState<ConfigSala['formato']>('2x2');
  const [baralho, setBaralho] = useState<ConfigSala['baralho']>('sujo');
  const [visibilidade, setVisibilidade] = useState<ConfigSala['visibilidade']>('publica');
  const [tempo, setTempo] = useState(true);
  const [enviando, setEnviando] = useState(false);
  return (
    <Dialogo titulo="Nova sala" aoFechar={aoFechar}>
      <form
        style={{ display: 'grid', gap: 14 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setEnviando(true);
          await aoCriar({ nome: nome.trim() || undefined, formato, baralho, visibilidade, tempo });
          setEnviando(false);
        }}
      >
        <div>
          <label className="rotulo" htmlFor="nome-sala">
            Nome da sala
          </label>
          <input id="nome-sala" className="campo" maxLength={30} value={nome} onChange={(e) => setNome(e.target.value)} placeholder={`Mesa de ${apelido}`} />
        </div>
        <Segmentado
          rotulo="Formato"
          valor={formato}
          aoMudar={setFormato}
          opcoes={[
            { valor: '1x1', texto: '1x1' },
            { valor: '2x2', texto: '2x2' },
            { valor: '3x3', texto: '3x3' },
          ]}
        />
        <Segmentado
          rotulo="Baralho"
          ajuda={AJUDA_BARALHO}
          valor={baralho}
          aoMudar={setBaralho}
          opcoes={[
            { valor: 'sujo', texto: 'Sujo (40)' },
            { valor: 'limpo', texto: 'Limpo (24)' },
          ]}
        />
        <Segmentado
          rotulo="Quem acha a sala"
          valor={visibilidade}
          aoMudar={setVisibilidade}
          opcoes={[
            { valor: 'publica', texto: 'Aparece na lista' },
            { valor: 'privada', texto: 'Só com o link' },
          ]}
        />
        <label className="alternar">
          Tempo limite para jogar (30s)
          <input type="checkbox" checked={tempo} onChange={(e) => setTempo(e.target.checked)} />
        </label>
        <div className="acoes">
          <button type="button" className="botao fantasma" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="botao primario" disabled={enviando}>
            Criar sala
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
