/** Hero H4, old side (our own code): groups collected in an object, so whole-number keys come out ascending. */
export interface Row {
  name: string;
  size: number;
}

export function groupBySize(rows: Row[]): { size: number; names: string[] }[] {
  const groups: Record<string, string[]> = {};
  for (const row of rows) (groups[String(row.size)] ??= []).push(row.name);
  return Object.entries(groups).map(([size, names]) => ({ size: Number(size), names }));
}
