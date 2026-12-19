/** Hero H1, old side (our own code): split one CSV line; a comma inside quotes does not split. */
export const splitCsvLine = (line: string): string[] => {
  const fields: string[] = [''];
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) fields.push('');
    else fields[fields.length - 1] += char;
  }
  return fields;
};
