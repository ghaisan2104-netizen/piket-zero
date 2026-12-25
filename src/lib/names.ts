/** Rapikan nama: hapus karakter tak terlihat, tanda baca, spasi ganda; huruf kecil. */
export function normalizeName(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Tampilan nama: Kapital Di Awal Kata. */
export function displayName(raw: string): string {
  return normalizeName(raw).replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatch = new Array(a.length).fill(false);
  const bMatch = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (!bMatch[j] && a[i] === b[j]) {
        aMatch[i] = bMatch[j] = true;
        matches++;
        break;
      }
    }
  }
  if (!matches) return 0;
  let t = 0;
  for (let i = 0, k = 0; i < a.length; i++) {
    if (!aMatch[i]) continue;
    while (!bMatch[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Kemiripan nama 0..1. Menangani singkatan di akhir ("Keisya Elysya Siska S")
 * dengan membandingkan juga awalan nama yang lebih panjang.
 */
export function nameSimilarity(a: string, b: string): number {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (!x || !y) return 0;
  let score = jaroWinkler(x, y);
  const xt = x.split(" ");
  const yt = y.split(" ");
  const [short, long] = xt.length <= yt.length ? [xt, yt] : [yt, xt];
  const abbreviated = short.length >= 2 && short.at(-1)!.length === 1;
  if (abbreviated) {
    const head = short.slice(0, -1);
    const initial = short.at(-1)!;
    const longHead = long.slice(0, head.length).join(" ");
    const initialOk = long.slice(head.length).some((w) => w.startsWith(initial));
    if (initialOk) score = Math.max(score, jaroWinkler(head.join(" "), longHead));
  }
  return score;
}

export interface NameMatch<T> { item: T; score: number }

export function bestMatches<T>(query: string, items: T[], getName: (t: T) => string, limit = 3): NameMatch<T>[] {
  return items
    .map((item) => ({ item, score: nameSimilarity(query, getName(item)) }))
    .sort((p, q) => q.score - p.score)
    .slice(0, limit);
}

export const AUTO_MATCH_THRESHOLD = 0.85;
