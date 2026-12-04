import { type Carta as TCarta, NOME_MANILHA, type Naipe, nomeCarta } from '@truco/engine';
import { COR_NAIPE } from './Naipes';

const PIPS: Record<string, [number, number][]> = {
  '2': [[50, 40], [50, 100]],
  '3': [[50, 36], [50, 70], [50, 104]],
  '4': [[33, 40], [67, 40], [33, 100], [67, 100]],
  '5': [[33, 40], [67, 40], [50, 70], [33, 100], [67, 100]],
  '6': [[33, 38], [67, 38], [33, 70], [67, 70], [33, 102], [67, 102]],
  '7': [[33, 38], [67, 38], [50, 54], [33, 70], [67, 70], [33, 102], [67, 102]],
};

function Pip({ naipe, x, y, t, invertido }: { naipe: Naipe; x: number; y: number; t: number; invertido?: boolean }) {
  return (
    <use
      href={`#naipe-${naipe}`}
      x={x - t / 2}
      y={y - t / 2}
      width={t}
      height={t}
      transform={invertido ? `rotate(180 ${x} ${y})` : undefined}
    />
  );
}

/** Figura simples para Q, J e K. */
function Figura({ valor, naipe }: { valor: 'Q' | 'J' | 'K'; naipe: Naipe }) {
  const cor = COR_NAIPE[naipe];
  return (
    <g>
      <rect x="22" y="26" width="56" height="88" rx="5" fill="var(--carta-figura)" stroke={cor} strokeWidth="1.5" />
      {/* corpo */}
      <path d="M30 114 C30 92 40 86 50 86 C60 86 70 92 70 114 Z" fill={cor} />
      <path d="M44 88 L50 100 L56 88" fill="none" stroke="var(--carta-papel)" strokeWidth="2.5" />
      {/* rosto */}
      {valor === 'Q' && <path d="M36 74 C34 54 40 44 50 44 C60 44 66 54 64 74 Z" fill="var(--naipe-preto)" opacity=".85" />}
      <ellipse cx="50" cy="68" rx="11" ry="13" fill="#efc9a4" />
      <circle cx="46" cy="66" r="1.6" fill="#2a1a10" />
      <circle cx="54" cy="66" r="1.6" fill="#2a1a10" />
      <path d="M46 74 Q50 77 54 74" fill="none" stroke="#2a1a10" strokeWidth="1.4" strokeLinecap="round" />
      {valor === 'K' && (
        <>
          <path d="M37 56 L39 40 L45 48 L50 36 L55 48 L61 40 L63 56 Z" fill="var(--ouro)" stroke="#8a6414" strokeWidth="1" />
          <path d="M42 78 Q50 90 58 78 Q50 84 42 78" fill="#6b4a2f" />
        </>
      )}
      {valor === 'Q' && <path d="M40 54 Q50 44 60 54 L57 50 L50 46 L43 50 Z" fill="var(--ouro)" stroke="#8a6414" strokeWidth="1" />}
      {valor === 'J' && (
        <>
          <path d="M36 58 Q50 40 66 56 Q52 52 36 58 Z" fill={cor} />
          <circle cx="64" cy="53" r="3" fill="var(--ouro)" />
        </>
      )}
      <Pip naipe={naipe} x={31} y={35} t={12} />
    </g>
  );
}

export function FaceCarta({ carta, manilha }: { carta: TCarta; manilha?: boolean }) {
  const cor = COR_NAIPE[carta.naipe];
  const pips = PIPS[carta.valor];
  return (
    <g fill={cor}>
      <rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="var(--carta-papel)" stroke={manilha ? 'var(--ouro)' : 'var(--carta-borda)'} strokeWidth={manilha ? 4 : 1.5} />
      <text x="8" y="23" fontSize="20" fontWeight="900" fontFamily="var(--fonte-texto)" fill={cor}>
        {carta.valor}
      </text>
      <Pip naipe={carta.naipe} x={14} y={34} t={13} />
      <g transform="rotate(180 50 70)">
        <text x="8" y="23" fontSize="20" fontWeight="900" fontFamily="var(--fonte-texto)" fill={cor}>
          {carta.valor}
        </text>
        <Pip naipe={carta.naipe} x={14} y={34} t={13} />
      </g>
      {pips && pips.map(([x, y], i) => <Pip key={i} naipe={carta.naipe} x={x} y={y} t={19} invertido={y > 72} />)}
      {carta.valor === 'A' && (
        <>
          <circle cx="50" cy="70" r="30" fill="none" stroke={cor} strokeWidth="1.2" strokeDasharray="2 3" />
          <Pip naipe={carta.naipe} x={50} y={70} t={42} />
        </>
      )}
      {(carta.valor === 'Q' || carta.valor === 'J' || carta.valor === 'K') && <Figura valor={carta.valor} naipe={carta.naipe} />}
      {manilha && (
        <g>
          <circle cx="84" cy="16" r="9" fill="var(--ouro)" />
          <path d="M84 9.5l1.9 4 4.3.5-3.2 2.9.9 4.3-3.9-2.2-3.9 2.2.9-4.3-3.2-2.9 4.3-.5z" fill="#fff8e1" />
        </g>
      )}
    </g>
  );
}

export function VersoCarta() {
  return (
    <g>
      <defs>
        <pattern id="losangos" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="var(--verso)" />
          <rect width="5" height="5" fill="var(--verso-escuro)" />
        </pattern>
      </defs>
      <rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="var(--carta-papel)" stroke="var(--carta-borda)" strokeWidth="1.5" />
      <rect x="8" y="8" width="84" height="124" rx="5" fill="url(#losangos)" />
      <ellipse cx="50" cy="70" rx="20" ry="24" fill="var(--carta-papel)" />
      <text x="50" y="81" textAnchor="middle" fontSize="30" fontFamily="var(--fonte-letreiro)" fill="var(--verso)">
        T
      </text>
    </g>
  );
}

export function descreverCarta(carta: TCarta | null, manilha?: string) {
  if (!carta) return 'Carta virada para baixo';
  const m = carta.valor === manilha ? `, manilha (${NOME_MANILHA[carta.naipe]})` : '';
  return nomeCarta(carta) + m;
}

/** Carta em SVG. Sem `carta` = verso. */
export function Carta({ carta, manilha, className, titulo }: { carta: TCarta | null; manilha?: string; className?: string; titulo?: string }) {
  const ehManilha = !!carta && carta.valor === manilha;
  return (
    <svg className={`carta ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={titulo ?? descreverCarta(carta, manilha)}>
      {carta ? <FaceCarta carta={carta} manilha={ehManilha} /> : <VersoCarta />}
    </svg>
  );
}
