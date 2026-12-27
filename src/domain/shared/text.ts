/** Text to compare names and descriptions (RF-FIN-11): no accents, lower case, single spaces. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
}

/** "1 peça", "3 peças". */
export const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
