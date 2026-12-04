import type { Naipe } from '@truco/engine';

export const COR_NAIPE: Record<Naipe, string> = {
  copas: 'var(--naipe-vermelho)',
  ouros: 'var(--naipe-vermelho)',
  espadas: 'var(--naipe-preto)',
  paus: 'var(--naipe-preto)',
};

/** Sprite com os naipes (formas distintas, não só cor). Renderizado uma vez no App. */
export function SpriteNaipes() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="naipe-copas" viewBox="0 0 24 24">
          <path d="M12 21.2C11 20.4 3 14.9 3 9.3 3 6.1 5.4 3.8 8.2 3.8c1.6 0 3 .8 3.8 2.1.8-1.3 2.2-2.1 3.8-2.1 2.8 0 5.2 2.3 5.2 5.5 0 5.6-8 11.1-9 11.9z" />
        </symbol>
        <symbol id="naipe-ouros" viewBox="0 0 24 24">
          <path d="M12 1.8 20.2 12 12 22.2 3.8 12z" />
        </symbol>
        <symbol id="naipe-espadas" viewBox="0 0 24 24">
          <path d="M12 1.8c-.9 1.2-8.6 7.4-8.6 12 0 2.7 2.1 4.5 4.5 4.5 1.4 0 2.5-.6 3.2-1.5-.2 1.9-1 3.6-2.3 5H15.2c-1.3-1.4-2.1-3.1-2.3-5 .7.9 1.8 1.5 3.2 1.5 2.4 0 4.5-1.8 4.5-4.5 0-4.6-7.7-10.8-8.6-12z" />
        </symbol>
        <symbol id="naipe-paus" viewBox="0 0 24 24">
          <circle cx="12" cy="6.6" r="4.4" />
          <circle cx="6.6" cy="13.4" r="4.4" />
          <circle cx="17.4" cy="13.4" r="4.4" />
          <path d="M10.6 11.5h2.8l1.6 10.7H9z" />
        </symbol>
      </defs>
    </svg>
  );
}

export function IconeNaipe({ naipe, tamanho = 16 }: { naipe: Naipe; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} fill={COR_NAIPE[naipe]} aria-hidden="true">
      <use href={`#naipe-${naipe}`} />
    </svg>
  );
}
