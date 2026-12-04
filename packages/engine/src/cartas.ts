export const NAIPES = ['ouros', 'espadas', 'copas', 'paus'] as const;
export type Naipe = (typeof NAIPES)[number];

/** Do mais fraco ao mais forte (baralho sujo). */
export const VALORES = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'] as const;
export type Valor = (typeof VALORES)[number];

export type TipoBaralho = 'sujo' | 'limpo';

export interface Carta {
  valor: Valor;
  naipe: Naipe;
}

export const NOME_MANILHA: Record<Naipe, string> = {
  ouros: 'Pica-fumo',
  espadas: 'Espadilha',
  copas: 'Copas',
  paus: 'Zap',
};

export function valoresDo(tipo: TipoBaralho): readonly Valor[] {
  return tipo === 'sujo' ? VALORES : VALORES.slice(4);
}

export function criarBaralho(tipo: TipoBaralho): Carta[] {
  const cartas: Carta[] = [];
  for (const valor of valoresDo(tipo)) {
    for (const naipe of NAIPES) cartas.push({ valor, naipe });
  }
  return cartas;
}

/** Fisher-Yates. `aleatorio` devolve um número em [0, 1). */
export function embaralhar<T>(itens: readonly T[], aleatorio: () => number): T[] {
  const r = [...itens];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function manilhaDe(vira: Carta, tipo: TipoBaralho): Valor {
  const valores = valoresDo(tipo);
  const i = valores.indexOf(vira.valor);
  return valores[(i + 1) % valores.length];
}

/** Força da carta aberta. Comuns: 0..9. Manilhas: 10..13 (pica-fumo..zap). */
export function forca(carta: Carta, manilha: Valor): number {
  if (carta.valor === manilha) return 10 + NAIPES.indexOf(carta.naipe);
  return VALORES.indexOf(carta.valor);
}

export function mesmaCarta(a: Carta, b: Carta): boolean {
  return a.valor === b.valor && a.naipe === b.naipe;
}

export function nomeCarta(c: Carta): string {
  const nomes: Partial<Record<Valor, string>> = { Q: 'Dama', J: 'Valete', K: 'Rei', A: 'Ás' };
  return `${nomes[c.valor] ?? c.valor} de ${c.naipe}`;
}
