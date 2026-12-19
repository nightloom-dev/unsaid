/** Hero H4, new side (our own code): groups collected in a Map, so they come out in the order first seen. */
export interface Row {
  name: string;
  size: number;
}

export function groupBySize(rows: Row[]): { size: number; names: string[] }[] {
  const groups = new Map<number, string[]>();
  for (const row of rows) groups.set(row.size, [...(groups.get(row.size) ?? []), row.name]);
  return [...groups].map(([size, names]) => ({ size, names }));
}
