import { AVATAR, type Avatar as TAvatar, type MensagemChat } from '@truco/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Avatar, CORES, NOMES_CHAPEU } from './arte/Avatar';
import { pedir, setChatAberto, useEstado } from './net';

export function Dialogo({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, button, select')?.focus();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener('keydown', tecla);
      anterior?.focus?.();
    };
  }, [aoFechar]);
  return (
    <div className="fundo-dialogo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div ref={ref} className="placa dialogo" role="dialog" aria-modal="true" aria-label={titulo}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

export function Segmentado<T extends string>({
  valor,
  opcoes,
  aoMudar,
  rotulo,
  desabilitado,
  ajuda,
}: {
  valor: T;
  opcoes: { valor: T; texto: string }[];
  aoMudar: (v: T) => void;
  rotulo: string;
  desabilitado?: boolean;
  ajuda?: string;
}) {
  return (
    <div>
      <span className="rotulo">{rotulo}</span>
      <div className="segmentado" role="group" aria-label={rotulo}>
        {opcoes.map((o) => (
          <button key={o.valor} type="button" aria-pressed={o.valor === valor} disabled={desabilitado} onClick={() => aoMudar(o.valor)}>
            {o.texto}
          </button>
        ))}
      </div>
      {ajuda && <p className="ajuda">{ajuda}</p>}
    </div>
  );
}

export const AJUDA_BARALHO = 'Sujo: baralho completo do truco. Limpo: sem 4, 5, 6 e 7.';

function Seletor({ rotulo, texto, aoMudar }: { rotulo: string; texto: string; aoMudar: (d: number) => void }) {
  return (
    <div className="seletor">
      <button type="button" onClick={() => aoMudar(-1)} aria-label={`${rotulo} anterior`}>
        ‹
      </button>
      <span>{texto}</span>
      <button type="button" onClick={() => aoMudar(1)} aria-label={`Próximo ${rotulo.toLowerCase()}`}>
        ›
      </button>
    </div>
  );
}

export function EditorAvatar({ avatar, aoMudar }: { avatar: TAvatar; aoMudar: (a: TAvatar) => void }) {
  const ciclo = (v: number, d: number, n: number) => (v + d + n) % n;
  return (
    <div className="editor-avatar">
      <Avatar avatar={avatar} tamanho={92} titulo="Seu avatar" />
      <div className="controles">
        <Seletor rotulo="Rosto" texto={`Rosto ${avatar.rosto + 1}`} aoMudar={(d) => aoMudar({ ...avatar, rosto: ciclo(avatar.rosto, d, AVATAR.rostos) })} />
        <Seletor rotulo="Chapéu" texto={NOMES_CHAPEU[avatar.chapeu]} aoMudar={(d) => aoMudar({ ...avatar, chapeu: ciclo(avatar.chapeu, d, AVATAR.chapeus) })} />
        <Seletor
          rotulo="Cor"
          texto={`Camisa ${avatar.cor + 1}`}
          aoMudar={(d) => aoMudar({ ...avatar, cor: ciclo(avatar.cor, d, Math.min(AVATAR.cores, CORES.length)) })}
        />
      </div>
    </div>
  );
}

export function Chat({ aoFechar, gaveta }: { aoFechar?: () => void; gaveta?: boolean }) {
  const chat = useEstado((e) => e.chat);
  const [texto, setTexto] = useState('');
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setChatAberto(true);
    return () => setChatAberto(false);
  }, []);
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
  }, [chat.length]);
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    const r = await pedir('chat:enviar', { texto: t });
    if (r.ok) setTexto('');
  };
  return (
    <section className={gaveta ? 'placa gaveta' : 'placa chat-lobby'} aria-label="Chat da sala">
      <div className="linha" style={{ alignItems: 'center' }}>
        <h2 style={{ margin: 0, flex: 1, fontSize: '1.1rem' }}>Conversa</h2>
        {aoFechar && (
          <button className="botao fantasma pequeno" onClick={aoFechar}>
            Fechar
          </button>
        )}
      </div>
      <div className="chat-lista" ref={lista} aria-live="polite">
        {chat.length === 0 && <p style={{ background: 'transparent', opacity: 0.8 }}>Ninguém falou nada ainda.</p>}
        {chat.map((m: MensagemChat) => (
          <p key={m.id}>
            <b>{m.apelido}:</b> {m.texto}
          </p>
        ))}
      </div>
      <form className="linha" onSubmit={enviar}>
        <input className="campo" value={texto} maxLength={200} onChange={(e) => setTexto(e.target.value)} placeholder="Mande um recado" aria-label="Mensagem" />
        <button className="botao primario" type="submit">
          Enviar
        </button>
      </form>
    </section>
  );
}

/** Contagem regressiva local a partir de um instante de referência. */
export function useRestante(restanteMs: number | null, desde: number) {
  const [agora, setAgora] = useState(() => performance.now());
  useEffect(() => {
    if (restanteMs === null) return;
    const id = setInterval(() => setAgora(performance.now()), 200);
    return () => clearInterval(id);
  }, [restanteMs, desde]);
  if (restanteMs === null) return null;
  return Math.max(0, restanteMs - (agora - desde));
}

/** Acompanha uma media query (girar o celular ou redimensionar a janela atualiza a tela). */
export function useMidia(consulta: string) {
  const [bate, setBate] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const f = () => setBate(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [consulta]);
  return bate;
}

export function useFechaAoClicarFora(aberto: boolean, fechar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const f = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) fechar();
    };
    const t = (e: KeyboardEvent) => e.key === 'Escape' && fechar();
    setTimeout(() => document.addEventListener('mousedown', f), 0);
    document.addEventListener('keydown', t);
    return () => {
      document.removeEventListener('mousedown', f);
      document.removeEventListener('keydown', t);
    };
  }, [aberto, fechar]);
  return ref;
}
