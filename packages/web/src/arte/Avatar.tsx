import type { Avatar as TAvatar } from '@truco/shared';
import { motion } from 'motion/react';

export const PELES = ['#f6d2b5', '#e9b48f', '#c98d63', '#a66a43', '#7a4a2c', '#57331d'];
export const CORES = ['#f2b632', '#2f6db3', '#1f5b3a', '#b3261e', '#7a4fb0', '#e07b39', '#3a8f8a', '#d9577f'];
/** Avatar fixo de um bot, sorteado a partir do nome (o mesmo bot tem sempre a mesma cara). */
export function avatarDoBot(nome: string | null): TAvatar {
  let h = 7;
  for (const c of nome ?? 'Bot') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { rosto: h % 6, chapeu: (h >> 3) % 6, cor: (h >> 6) % CORES.length };
}

export const NOMES_CHAPEU = ['Sem chapéu', 'Boné', 'Chapéu de palha', 'Boina', 'Cartola', 'Lenço'];

export type Expressao =
  | 'neutro'
  | 'piscar'
  | 'sobrancelhas'
  | 'bochecha'
  | 'lingua'
  | 'bico'
  | 'olhos_fechados'
  | 'joinha'
  | 'nao'
  | 'exaltado'
  | 'feliz';

export const EXPRESSAO_DO_SINAL: Record<string, Expressao> = {
  zap: 'piscar',
  copas: 'sobrancelhas',
  espadilha: 'bochecha',
  picafumo: 'lingua',
  tres: 'bico',
  nada: 'olhos_fechados',
  vai: 'joinha',
  corre: 'nao',
};

const OLHO = '#2a1a10';

function Olhos({ e }: { e: Expressao }) {
  const fechado = (x: number) => <path d={`M${x - 4} 50 Q${x} 53 ${x + 4} 50`} stroke={OLHO} strokeWidth="2.2" fill="none" strokeLinecap="round" />;
  const aberto = (x: number) => <circle cx={x} cy="50" r={e === 'exaltado' ? 3.6 : 3} fill={OLHO} />;
  if (e === 'olhos_fechados') return <>{fechado(41)}{fechado(59)}</>;
  if (e === 'piscar') return <>{fechado(41)}{aberto(59)}</>;
  return <>{aberto(41)}{aberto(59)}</>;
}

function Sobrancelhas({ e }: { e: Expressao }) {
  const y = e === 'sobrancelhas' ? 36 : 42;
  if (e === 'exaltado') {
    return (
      <g stroke={OLHO} strokeWidth="2.6" strokeLinecap="round">
        <path d="M35 41 L46 45" />
        <path d="M65 41 L54 45" />
      </g>
    );
  }
  return (
    <g stroke={OLHO} strokeWidth="2.4" strokeLinecap="round" fill="none">
      <path d={`M36 ${y + 1} Q41 ${y - 2} 46 ${y + 1}`} />
      <path d={`M54 ${y + 1} Q59 ${y - 2} 64 ${y + 1}`} />
    </g>
  );
}

function Boca({ e }: { e: Expressao }) {
  switch (e) {
    case 'lingua':
      return (
        <g>
          <path d="M42 62 Q50 66 58 62" stroke={OLHO} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M45 63 Q50 74 55 63 Z" fill="#d9577f" />
        </g>
      );
    case 'bico':
      return <ellipse cx="50" cy="64" rx="3.5" ry="3" fill="#8a3b2b" />;
    case 'bochecha':
      return (
        <g>
          <circle cx="62" cy="60" r="7" fill="#e8977a" opacity=".55" />
          <path d="M46 64 L52 64" stroke={OLHO} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'exaltado':
      return <ellipse cx="50" cy="64" rx="8" ry="7" fill="#5a1f17" />;
    case 'nao':
      return <path d="M43 64 L57 64" stroke={OLHO} strokeWidth="2.2" strokeLinecap="round" />;
    case 'feliz':
    case 'joinha':
      return <path d="M40 60 Q50 72 60 60 Z" fill="#5a1f17" />;
    default:
      return <path d="M42 61 Q50 67 58 61" stroke={OLHO} strokeWidth="2.2" fill="none" strokeLinecap="round" />;
  }
}

function Chapeu({ tipo, cor }: { tipo: number; cor: string }) {
  switch (tipo) {
    case 1: // boné
      return (
        <g>
          <path d="M27 38 C27 20 73 20 73 38 Z" fill={cor} />
          <path d="M60 36 Q80 34 86 40 Q72 42 58 40 Z" fill={cor} stroke="rgba(0,0,0,.25)" />
          <circle cx="50" cy="22" r="2.5" fill="rgba(0,0,0,.3)" />
        </g>
      );
    case 2: // palha
      return (
        <g>
          <ellipse cx="50" cy="35" rx="38" ry="7" fill="#e3c06c" stroke="#a88633" />
          <path d="M33 35 C33 16 67 16 67 35 Z" fill="#e8c977" stroke="#a88633" />
          <path d="M33 31 L67 31" stroke="#b3261e" strokeWidth="4" />
        </g>
      );
    case 3: // boina
      return (
        <g>
          <ellipse cx="46" cy="30" rx="26" ry="11" fill="#2b3a45" />
          <circle cx="47" cy="19" r="2.5" fill="#2b3a45" />
        </g>
      );
    case 4: // cartola
      return (
        <g>
          <ellipse cx="50" cy="32" rx="30" ry="5" fill="#1c1c1c" />
          <rect x="34" y="6" width="32" height="26" rx="2" fill="#1c1c1c" />
          <rect x="34" y="24" width="32" height="5" fill="#b3261e" />
        </g>
      );
    case 5: // lenço
      return (
        <g>
          <path d="M26 40 C26 18 74 18 74 40 L70 36 C60 30 40 30 30 36 Z" fill="#b3261e" />
          <g fill="#fbf3e0">
            <circle cx="40" cy="28" r="1.6" />
            <circle cx="50" cy="25" r="1.6" />
            <circle cx="60" cy="28" r="1.6" />
          </g>
          <path d="M72 38 L82 46 L74 46 Z" fill="#b3261e" />
        </g>
      );
    default: // cabelo
      return <path d="M27 44 C24 20 50 16 60 22 C70 20 78 30 73 44 C70 34 62 30 50 31 C40 30 31 34 27 44 Z" fill="#3a2414" />;
  }
}

export function Avatar({ avatar, expressao = 'neutro', tamanho = 56, titulo }: { avatar: TAvatar; expressao?: Expressao; tamanho?: number; titulo?: string }) {
  const pele = PELES[avatar.rosto % PELES.length];
  const cor = CORES[avatar.cor % CORES.length];
  const balanca = expressao === 'nao' ? { rotate: [0, -14, 14, -10, 10, 0] } : expressao === 'exaltado' ? { scale: [1, 1.15, 1] } : { rotate: 0, scale: 1 };
  return (
    <svg className="avatar" width={tamanho} height={tamanho} viewBox="0 0 100 100" role="img" aria-label={titulo}>
      <circle cx="50" cy="50" r="49" fill="var(--avatar-fundo)" />
      <clipPath id="recorte-avatar">
        <circle cx="50" cy="50" r="49" />
      </clipPath>
      <g clipPath="url(#recorte-avatar)">
        <path d="M14 104 C14 80 30 74 50 74 C70 74 86 80 86 104 Z" fill={cor} />
        <path d="M43 74 L50 84 L57 74" fill={pele} />
      </g>
      <motion.g animate={balanca} transition={{ duration: 0.8 }} style={{ originX: '50px', originY: '70px' }}>
        <ellipse cx="50" cy="52" rx="24" ry="27" fill={pele} />
        <ellipse cx="26" cy="54" rx="4" ry="6" fill={pele} />
        <ellipse cx="74" cy="54" rx="4" ry="6" fill={pele} />
        <Sobrancelhas e={expressao} />
        <Olhos e={expressao} />
        <path d="M50 52 Q47 58 51 59" stroke="rgba(0,0,0,.35)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <Boca e={expressao} />
        <Chapeu tipo={avatar.chapeu} cor={cor} />
      </motion.g>
      {expressao === 'joinha' && (
        <g transform="translate(66 62)">
          <circle cx="12" cy="12" r="13" fill="var(--cerveja)" />
          <path d="M6 12 h3 v8 h-3z M10 20 h7 c1.5 0 2.5-1 2.7-2.4l.8-5c.2-1.4-.8-2.6-2.2-2.6h-4.3l.8-3.6c.2-1.2-.6-2.4-1.9-2.4L10 11z" fill="#2e1c10" />
        </g>
      )}
    </svg>
  );
}
