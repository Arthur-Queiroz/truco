import type { VisaoJogo } from '@truco/shared';
import { motion } from 'motion/react';
import { nomeTime } from '../layout';

/** Risquinhos de giz em grupos de 5 (o quinto cortando os quatro). */
function Tracos({ pontos }: { pontos: number }) {
  const tracos = [];
  for (let i = 0; i < pontos; i++) {
    const grupo = Math.floor(i / 5);
    const pos = i % 5;
    const x0 = grupo * 38 + 4;
    const d = pos < 4 ? `M${x0 + pos * 7} 4 L${x0 + pos * 7 + 1} 22` : `M${x0 - 3} 18 L${x0 + 26} 7`;
    tracos.push(
      <motion.path
        key={i}
        d={d}
        stroke="var(--giz)"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, delay: 0.05 * (i % 5) }}
      />,
    );
  }
  return (
    <svg className="tracos" viewBox="0 0 112 26" aria-hidden="true" preserveAspectRatio="xMinYMid meet">
      {tracos}
    </svg>
  );
}

const NOME_VALOR: Record<number, string> = { 1: 'Vale 1', 3: 'Truco: 3', 6: 'Seis', 9: 'Nove', 12: 'Doze' };

export function Lousa({ visao, aoVerRodadas }: { visao: VisaoJogo; aoVerRodadas: () => void }) {
  const meuTime = visao.eu === null ? null : ((visao.eu % 2) as 0 | 1);
  const ordem: (0 | 1)[] = meuTime === 1 ? [1, 0] : [0, 1];
  const m = visao.mao;
  const especial = m.especial === 'onze' ? 'Mão de onze' : m.especial === 'ferro' ? 'Mão de ferro' : null;
  return (
    <div className="lousa lousa-placar giz" role="group" aria-label="Placar">
      {ordem.map((t) => (
        <div key={t} className={`time-placar t${t}`}>
          <span className="nome-time">{nomeTime(t, meuTime)}</span>
          <motion.span key={visao.placar[t]} className="pontos" initial={{ scale: 1.6 }} animate={{ scale: 1 }} aria-label={`${nomeTime(t, meuTime)}: ${visao.placar[t]} pontos`}>
            {visao.placar[t]}
          </motion.span>
          <Tracos pontos={visao.placar[t]} />
        </div>
      ))}
      <button className="info-mao" onClick={aoVerRodadas} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'inherit', padding: 0 }} aria-label="Ver as rodadas desta mão">
        <div className="valor">{NOME_VALOR[m.valor] ?? `Vale ${m.valor}`}</div>
        <div>{especial ?? `Manilha: ${m.manilha}`}</div>
        <span className="rodadas-bolinhas" aria-hidden="true">
          {[0, 1, 2].map((i) => {
            const r = m.rodadas[i]?.resultado;
            return <i key={i} className={r === null || r === undefined ? '' : r === 'empate' ? 'empate' : `t${r}`} />;
          })}
        </span>
      </button>
    </div>
  );
}
