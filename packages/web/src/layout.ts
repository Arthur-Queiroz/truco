/** Posição (em %) de cada assento relativo: 0 = você (embaixo), seguindo no sentido anti-horário. */
const POSICOES: Record<number, { x: number; y: number }[]> = {
  2: [
    { x: 50, y: 86 },
    { x: 50, y: 10 },
  ],
  4: [
    { x: 50, y: 86 },
    { x: 91, y: 50 },
    { x: 50, y: 10 },
    { x: 9, y: 50 },
  ],
  6: [
    { x: 50, y: 86 },
    { x: 89, y: 70 },
    { x: 89, y: 28 },
    { x: 50, y: 9 },
    { x: 11, y: 28 },
    { x: 11, y: 70 },
  ],
};

export function posicaoAssento(assento: number, referencia: number, n: number) {
  const relativo = (assento - referencia + n) % n;
  return POSICOES[n][relativo];
}

/** Onde a carta jogada por um assento pousa na mesa. */
export function posicaoJogada(assento: number, referencia: number, n: number) {
  const p = posicaoAssento(assento, referencia, n);
  const fx = n === 6 ? 0.55 : 0.6;
  const fy = 0.55;
  return { x: 50 + (p.x - 50) * fx, y: 50 + (p.y - 50) * fy };
}

export const nomeTime = (time: 0 | 1, meuTime: 0 | 1 | null) =>
  meuTime === null ? `Time ${time + 1}` : time === meuTime ? 'Nós' : 'Eles';
