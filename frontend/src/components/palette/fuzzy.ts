export interface Match {
  score: number;
  /** Positions of the letters that matched. */
  hits: number[];
}

const isBoundary = (text: string, index: number) =>
  index === 0 || /[^a-z0-9]/i.test(text[index - 1]) || (/[a-z]/.test(text[index - 1]) && /[A-Z]/.test(text[index]));

function matchWord(word: string, text: string, lower: string, nameStart: number): Match | null {
  let best: Match | null = null;
  for (let at = lower.indexOf(word); at !== -1; at = lower.indexOf(word, at + 1)) {
    const score = 100 + (at >= nameStart ? 40 : 0) + (isBoundary(text, at) ? 30 : 0) + (at === nameStart ? 20 : 0);
    if (!best || score > best.score) best = { score, hits: Array.from(word, (_, index) => at + index) };
  }
  if (best || word.length < 2) return best;
  // The letters in order but not next to each other. Only in the name: a long path contains almost any letters.
  const hits: number[] = [];
  let at = nameStart;
  for (const letter of word) {
    at = lower.indexOf(letter, at);
    if (at === -1) return null;
    hits.push(at++);
  }
  const boundaries = hits.filter((index) => isBoundary(text, index)).length;
  const spread = hits[hits.length - 1] - hits[0] + 1 - word.length;
  return { score: 40 + boundaries * 8 - Math.min(spread, 30), hits };
}

/** Every word of the query has to appear. The part after the last slash counts most. */
export function fuzzy(query: string, text: string): Match | null {
  // Some capital letters get longer in lower case, which would move all positions.
  const lower = Array.from(text, (letter) => (letter.toLowerCase().length === letter.length ? letter.toLowerCase() : letter)).join("");
  const nameStart = text.lastIndexOf("/", text.length - 2) + 1;
  let score = -text.length / 20;
  const hits = new Set<number>();
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const match = matchWord(word, text, lower, nameStart);
    if (!match) return null;
    score += match.score;
    for (const hit of match.hits) hits.add(hit);
  }
  return { score, hits: [...hits].sort((a, b) => a - b) };
}

/** The best matches first. Equal scores keep the order of the list. */
export function search<T>(query: string, items: T[], text: (item: T) => string, limit: number): { item: T; match: Match }[] {
  const found: { item: T; match: Match }[] = [];
  for (const item of items) {
    const match = fuzzy(query, text(item));
    if (match) found.push({ item, match });
  }
  return found.sort((a, b) => b.match.score - a.match.score).slice(0, limit);
}
