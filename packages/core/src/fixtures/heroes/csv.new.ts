/** Hero H1, new side (our own code): the loop became a split on commas followed by an even count of quotes. */
export const splitCsvLine = (line: string): string[] =>
  line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((field) => field.replaceAll('"', ''));
