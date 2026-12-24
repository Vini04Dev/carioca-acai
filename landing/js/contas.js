// Contas curtas usadas em todas as animações.

/** Mantém v entre a e b. */
export const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Quanto de v já passou entre a e b, de 0 a 1. */
export const trecho = (v, a, b) => limitar((v - a) / (b - a));

/** Começa e termina devagar. */
export const suave = (t) => t * t * (3 - 2 * t);

/** Vai de a até b conforme t vai de 0 a 1. */
export const misturar = (a, b, t) => a + (b - a) * t;
/** Sorteio que dá sempre o mesmo resultado para o mesmo número. */
export const sorte = (n) => {
    const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return s - Math.floor(s);
};
