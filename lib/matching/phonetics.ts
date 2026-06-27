/**
 * String-matching primitives for noisy, transliterated, multilingual names.
 *
 * Implemented inline (no external deps) and tuned for Indian-name spelling
 * drift, where the same person is written Savita/Savitha, Lakshmi/Laxmi,
 * Prakash/Prakaash, Mohammed/Mohd across centers. We expose:
 *   - transliterate(): Devanagari → Latin (best-effort) + cleanup
 *   - normalizeName(): canonical lowercase latin form
 *   - jaroWinkler(): forgiving edit similarity (good for typos / vowel drift)
 *   - phoneticKey() / phoneticKeyAlt(): two phonetic codes (Double-Metaphone-style)
 *     used both as blocking buckets and as a name-similarity backstop.
 */

// ---------------------------------------------------------------------------
// Transliteration (Devanagari → Latin, best-effort) + normalization
// ---------------------------------------------------------------------------

const DEVANAGARI: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  'क्ष': 'ksh', 'त्र': 'tr', 'ज्ञ': 'gy', 'ळ': 'l',
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '',
};

export function transliterate(input: string): string {
  if (!input) return '';
  let out = '';
  for (const ch of input) {
    out += DEVANAGARI[ch] ?? ch;
  }
  return out;
}

/** Canonical name form: transliterate, lowercase, strip honorifics/punctuation. */
export function normalizeName(input: string | null | undefined): string {
  if (!input) return '';
  let s = transliterate(input).toLowerCase();
  s = s.replace(/[^a-z\s]/g, ' ');
  // drop common honorifics / noise tokens
  const drop = new Set(['mr', 'mrs', 'ms', 'shri', 'smt', 'kumari', 'baba', 'ji', 'the', 'son', 'of', 'wo', 'so', 'do']);
  s = s
    .split(/\s+/)
    .filter((t) => t && !drop.has(t))
    .join(' ')
    .trim();
  return s;
}

// ---------------------------------------------------------------------------
// Jaro–Winkler similarity
// ---------------------------------------------------------------------------

function jaro(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  const len1 = s1.length;
  const len2 = s2.length;
  if (len1 === 0 || len2 === 0) return 0;

  const matchDistance = Math.max(0, Math.floor(Math.max(len1, len2) / 2) - 1);
  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);

  let matches = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let t = 0;
  let k = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) t++;
    k++;
  }
  const transpositions = t / 2;
  return (matches / len1 + matches / len2 + (matches - transpositions) / matches) / 3;
}

/** Jaro–Winkler with the standard 0.1 prefix scaling (boosts common prefixes). */
export function jaroWinkler(a: string, b: string): number {
  const j = jaro(a, b);
  let prefix = 0;
  for (let i = 0; i < Math.min(4, a.length, b.length); i++) {
    if (a[i] === b[i]) prefix++;
    else break;
  }
  return j + prefix * 0.1 * (1 - j);
}

/** Token-aware Jaro–Winkler: best alignment of name tokens (handles reordered
 *  / partial names like "Savita Desai" vs "Desai Savita" or just "Savita"). */
export function nameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = a.split(/\s+/).filter(Boolean);
  const tb = b.split(/\s+/).filter(Boolean);
  if (ta.length === 0 || tb.length === 0) return 0;
  // greedy best-match average over the shorter token set
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  let sum = 0;
  for (const x of short) {
    let best = 0;
    for (const y of long) best = Math.max(best, jaroWinkler(x, y));
    sum += best;
  }
  const tokenScore = sum / short.length;
  // also compare the whole strings to reward full matches
  return Math.max(tokenScore, jaroWinkler(a.replace(/\s/g, ''), b.replace(/\s/g, '')));
}

// ---------------------------------------------------------------------------
// Phonetic key (Double-Metaphone-style, two codes) tuned for transliteration
// ---------------------------------------------------------------------------

/** Collapse a normalized latin string to a consonant-skeleton phonetic code.
 *  `variant='alt'` treats sibilants/aspirates differently so we get a second
 *  code that catches sh/s and ph/f style cross-spellings. */
function encode(token: string, variant: 'primary' | 'alt'): string {
  let s = token.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';

  // normalize common Indic transliteration digraphs first
  s = s
    .replace(/(.)\1+/g, '$1')      // collapse doubled letters (prakaash → prakash)
    .replace(/ph/g, 'f')
    .replace(/gh|kh|dh|th|bh|ch/g, (m) => m[0]) // de-aspirate: kh→k, th→t, ch→c...
    .replace(/ck/g, 'k')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j');

  if (variant === 'primary') {
    s = s.replace(/sh/g, 's').replace(/c/g, 'k');
  } else {
    s = s.replace(/sh/g, 'x').replace(/c/g, 's'); // alt keeps sh distinct, soft-c
  }

  // map vowels (keep only a leading vowel as a placeholder)
  const first = s[0];
  s = s.replace(/[aeiou]/g, '');
  if ('aeiou'.includes(first)) s = first + s;

  // squeeze repeats again after vowel drop
  s = s.replace(/(.)\1+/g, '$1');
  return s.slice(0, 8);
}

/** Primary phonetic code for a (possibly multi-token) name. */
export function phoneticKey(name: string | null | undefined): string {
  const n = normalizeName(name);
  if (!n) return '';
  return n.split(/\s+/).map((t) => encode(t, 'primary')).filter(Boolean).join(' ');
}

/** Alternate phonetic code (sibilant/aspirate-sensitive). */
export function phoneticKeyAlt(name: string | null | undefined): string {
  const n = normalizeName(name);
  if (!n) return '';
  return n.split(/\s+/).map((t) => encode(t, 'alt')).filter(Boolean).join(' ');
}

/** True if two names share any phonetic token under either coding. */
export function phoneticEqual(
  aPrimary: string | null,
  aAlt: string | null,
  bPrimary: string | null,
  bAlt: string | null
): boolean {
  const aset = new Set([...(aPrimary || '').split(/\s+/), ...(aAlt || '').split(/\s+/)].filter(Boolean));
  const bset = [...(bPrimary || '').split(/\s+/), ...(bAlt || '').split(/\s+/)].filter(Boolean);
  return bset.some((t) => aset.has(t));
}
