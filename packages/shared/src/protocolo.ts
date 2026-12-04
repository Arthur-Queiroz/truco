import { z } from 'zod';
import type { EventoVisivel, VisaoJogo } from './visao';

// ---------- Constantes ----------

export const AVATAR = { rostos: 6, chapeus: 6, cores: 8 } as const;

export const REACOES = [
  { id: 'truco_ladrao', texto: 'TRUCO, ladrão!' },
  { id: 'vem_de_zap', texto: 'Vem de zap!' },
  { id: 'boa_parceiro', texto: 'Boa, parceiro' },
  { id: 'chora', texto: 'Chora!' },
  { id: 'risada', texto: '😂' },
  { id: 'susto', texto: '😱' },
  { id: 'fogo', texto: '🔥' },
  { id: 'palmas', texto: '👏' },
] as const;
export type ReacaoId = (typeof REACOES)[number]['id'];

export const SINAIS = [
  { id: 'zap', nome: 'Zap', gesto: 'Piscar um olho' },
  { id: 'copas', nome: 'Copas', gesto: 'Levantar as sobrancelhas' },
  { id: 'espadilha', nome: 'Espadilha', gesto: 'Inflar a bochecha' },
  { id: 'picafumo', nome: 'Pica-fumo', gesto: 'Mostrar a língua' },
  { id: 'tres', nome: 'Três', gesto: 'Fazer bico' },
  { id: 'nada', nome: 'Nada', gesto: 'Fechar os olhos' },
  { id: 'vai', nome: 'Vai!', gesto: 'Joinha' },
  { id: 'corre', nome: 'Corre!', gesto: 'Abanar a cabeça' },
] as const;
export type SinalId = (typeof SINAIS)[number]['id'];

export const ALFABETO_CODIGO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const TAMANHO_CODIGO = 5;

// ---------- Esquemas (cliente → servidor) ----------

const texto = (min: number, max: number) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(min).max(max));

export const zAvatar = z.object({
  rosto: z.number().int().min(0).max(AVATAR.rostos - 1),
  chapeu: z.number().int().min(0).max(AVATAR.chapeus - 1),
  cor: z.number().int().min(0).max(AVATAR.cores - 1),
});
export type Avatar = z.infer<typeof zAvatar>;

export const zPerfil = z.object({ apelido: texto(2, 16), avatar: zAvatar });
export type Perfil = z.infer<typeof zPerfil>;

export const zFormato = z.enum(['1x1', '2x2', '3x3']);
export type Formato = z.infer<typeof zFormato>;

export const zConfigSala = z.object({
  nome: texto(1, 30),
  formato: zFormato,
  baralho: z.enum(['sujo', 'limpo']),
  visibilidade: z.enum(['publica', 'privada']),
  tempo: z.boolean(),
});
export type ConfigSala = z.infer<typeof zConfigSala>;

export const zCodigo = z
  .string()
  .transform((s) => s.trim().toUpperCase())
  .pipe(z.string().regex(new RegExp(`^[${ALFABETO_CODIGO}]{${TAMANHO_CODIGO}}$`)));

export const zVersao = z.number().int().min(0);
export const zId = z.string().min(1).max(40);

export const esquemas = {
  'home:assinar': z.object({}).optional(),
  'home:cancelar': z.object({}).optional(),
  'sala:criar': z.object({ perfil: zPerfil, config: zConfigSala.partial({ nome: true }) }),
  'sala:entrar': z.object({ codigo: zCodigo, perfil: zPerfil }),
  'sala:sair': z.object({}).optional(),
  'sala:sentar': z.object({ assento: z.number().int().min(0).max(5).nullable() }),
  'sala:configurar': zConfigSala.partial(),
  'sala:mover': z.object({ membroId: zId, assento: z.number().int().min(0).max(5).nullable() }),
  'sala:expulsar': z.object({ membroId: zId }),
  'sala:bot': z.object({ assento: z.number().int().min(0).max(5), bot: z.boolean() }),
  'sala:embaralhar': z.object({}).optional(),
  'sala:iniciar': z.object({}).optional(),
  'sala:revanche': z.object({}).optional(),
  'sala:lobby': z.object({}).optional(),
  'sala:encerrarPartida': z.object({}).optional(),
  'sala:pedirCadeira': z.object({ assento: z.number().int().min(0).max(5) }),
  'sala:decidirCadeira': z.object({ pedidoId: zId, aprovar: z.boolean() }),
  'jogo:jogar': z.object({ posicao: z.number().int().min(0).max(2), encoberta: z.boolean().optional(), versao: zVersao }),
  'jogo:truco': z.object({ versao: zVersao }),
  'jogo:responder': z.object({ resposta: z.enum(['aceitar', 'correr', 'aumentar']), versao: zVersao }),
  'jogo:onze': z.object({ decisao: z.enum(['jogar', 'correr']), versao: zVersao }),
  'chat:enviar': z.object({ texto: texto(1, 200) }),
  'reacao:enviar': z.object({ reacao: z.enum(REACOES.map((r) => r.id) as [ReacaoId, ...ReacaoId[]]) }),
  'sinal:enviar': z.object({ sinal: z.enum(SINAIS.map((s) => s.id) as [SinalId, ...SinalId[]]) }),
} as const;

export type EventoCliente = keyof typeof esquemas;
export type PayloadCliente<E extends EventoCliente> = z.input<(typeof esquemas)[E]>;

export type Resposta<T = unknown> = { ok: true; dados?: T } | { ok: false; erro: { codigo: string; mensagem: string } };

// ---------- Servidor → cliente ----------

export interface ResumoSala {
  codigo: string;
  nome: string;
  formato: Formato;
  baralho: 'sujo' | 'limpo';
  ocupacao: number;
  capacidade: number;
  estado: EstadoSala;
}

export type EstadoSala = 'lobby' | 'jogando' | 'fim';

export interface MembroPublico {
  id: string;
  apelido: string;
  avatar: Avatar;
  conectado: boolean;
  assento: number | null;
}

export interface AssentoPublico {
  membroId: string | null;
  bot: boolean;
  /** Nome do bot posto no lobby (null quando o bot só cobre alguém que caiu ou saiu). */
  nomeBot: string | null;
}

export interface EstadoSalaMsg {
  codigo: string;
  config: ConfigSala;
  estado: EstadoSala;
  criadorId: string;
  euId: string;
  membros: MembroPublico[];
  assentos: AssentoPublico[];
  /** Só para o criador. */
  pedidosCadeira: { id: string; membroId: string; assento: number }[];
  /** Assentos com jogador caído durante a partida e quanto falta para o bot assumir. */
  pausa: { assento: number; restanteMs: number }[];
}

export interface PrazoMsg {
  assentos: number[];
  restanteMs: number;
  totalMs: number;
}

export interface EstadoJogoMsg {
  versao: number;
  visao: VisaoJogo;
  prazo: PrazoMsg | null;
  pausado: boolean;
}

export interface EventosJogoMsg {
  versao: number;
  eventos: EventoVisivel[];
}

export interface MensagemChat {
  id: string;
  membroId: string;
  apelido: string;
  texto: string;
  em: number;
}

export type MotivoEncerrada = 'expulso' | 'sala_apagada' | 'reinicio' | 'sessao_substituida';

export interface EventosServidor {
  ola: { bootId: string };
  'home:salas': ResumoSala[];
  'sala:estado': EstadoSalaMsg;
  'sala:historico': MensagemChat[];
  'jogo:estado': EstadoJogoMsg | null;
  'jogo:eventos': EventosJogoMsg;
  'chat:mensagem': MensagemChat;
  reacao: { membroId: string; reacao: ReacaoId };
  sinal: { membroId: string; sinal: SinalId };
  'sala:encerrada': { motivo: MotivoEncerrada };
}
