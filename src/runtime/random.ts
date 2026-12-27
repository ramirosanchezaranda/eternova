/** Bytes al azar que salen de una semilla (mulberry32). Alcanzan para un juego, no para una clave de verdad. */
export function randomFrom(seed: number): (length: number) => Uint8Array {
  let state = seed;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) & 0xFF;
  };
  return length => Uint8Array.from({ length }, next);
}
