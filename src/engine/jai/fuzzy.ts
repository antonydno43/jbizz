/** Fuzzy matching: Jaro-Winkler + trigram similarity (the same trigram idea as PostgreSQL pg_trgm). */
export function jaroWinkler(a: string, b: string): number {
  const s1 = a.toLowerCase();
  const s2 = b.toLowerCase();
  if (s1 === s2) return 1;
  if (!s1.length || !s2.length) return 0;
  const dist = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const m1 = new Array<boolean>(s1.length).fill(false);
  const m2 = new Array<boolean>(s2.length).fill(false);
  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const lo = Math.max(0, i - dist);
    const hi = Math.min(s2.length - 1, i + dist);
    for (let j = lo; j <= hi; j++) {
      if (!m2[j] && s1[i] === s2[j]) {
        m1[i] = true;
        m2[j] = true;
        matches++;
        break;
      }
    }
  }
  if (matches === 0) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!m1[i]) continue;
    while (!m2[k]) k++;
    if (s1[i] !== s2[k]) t++;
    k++;
  }
  const jaro = (matches / s1.length + matches / s2.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, s1.length, s2.length); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

function trigrams(s: string): Set<string> {
  const padded = `  ${s.toLowerCase().trim()} `;
  const set = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) set.add(padded.slice(i, i + 3));
  return set;
}

export function trigramSimilarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const g of ta) if (tb.has(g)) inter++;
  return inter / (ta.size + tb.size - inter);
}

/** Name similarity tolerant of partial names ("rajesh" vs "Rajesh Kumar Traders"). */
export function nameSimilarity(query: string, candidate: string): number {
  const q = query.trim().toLowerCase();
  const c = candidate.trim().toLowerCase();
  if (!q || !c) return 0;
  let best = Math.max(jaroWinkler(q, c), trigramSimilarity(q, c));
  for (const w of c.split(/\s+/)) best = Math.max(best, jaroWinkler(q, w) * 0.98);
  if (c.startsWith(q)) best = Math.max(best, 0.93);
  return Math.min(1, best);
}

export function rankMatches<T>(query: string, candidates: T[], nameOf: (t: T) => string): { item: T; score: number }[] {
  return candidates
    .map((item) => ({ item, score: nameSimilarity(query, nameOf(item)) }))
    .sort((a, b) => b.score - a.score);
}
