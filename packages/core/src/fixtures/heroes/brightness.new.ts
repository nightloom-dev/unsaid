/** Hero H2, new side (our own code): the same shift, rounded to the nearest level. */
export function adjustBrightness(data: Uint8Array, amount: number): Uint8Array {
  const out = new Uint8Array(data.length);
  data.forEach((level, i) => {
    out[i] = i % 4 === 3 ? level : Math.max(0, Math.min(255, Math.round(level + amount * 255)));
  });
  return out;
}
