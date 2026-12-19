/** Hero H2, old side (our own code): shift every colour channel; the typed array cuts the fraction off. */
export function adjustBrightness(data: Uint8Array, amount: number): Uint8Array {
  const out = new Uint8Array(data.length);
  data.forEach((level, i) => {
    out[i] = i % 4 === 3 ? level : Math.max(0, Math.min(255, level + amount * 255));
  });
  return out;
}
