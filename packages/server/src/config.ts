export interface Tempos {
  jogada: number;
  resposta: number;
  reconexao: number;
  salaVazia: number;
  bot: number;
  fimMao: number;
  /** Tempo das animações, somado ao prazo e ao bot para ninguém perder tempo assistindo. */
  graca: { distribuiu: number; rodada: number; padrao: number };
}

export const TEMPOS_PADRAO: Tempos = {
  jogada: 30_000,
  resposta: 20_000,
  reconexao: 60_000,
  salaVazia: 5 * 60_000,
  bot: 1_100,
  fimMao: 2_800,
  graca: { distribuiu: 2_000, rodada: 1_400, padrao: 400 },
};

export const LIMITES = {
  salas: 100,
  membrosPorSala: 30,
  historicoChat: 50,
  acoesPorSegundo: 20,
  chatJanelaMs: 5_000,
  chatPorJanela: 5,
  criarJanelaMs: 60_000,
  criarPorJanela: 3,
  tamanhoMensagem: 4_096,
};
