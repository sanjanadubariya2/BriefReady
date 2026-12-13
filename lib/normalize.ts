// Text normalisation with an index map back to the original string.
// Used to check that a quote really appears in the client's request and to
// find its exact character span for highlighting.

const SINGLE_QUOTES = /[‘’‚‛′`´]/;
const DOUBLE_QUOTES = /[“”„‟″«»]/;
const DASHES = /[‐‑‒–—―−]/;

function normChar(ch: string): string {
  let c = ch.normalize("NFKC").toLowerCase();
  if (SINGLE_QUOTES.test(c)) c = "'";
  else if (DOUBLE_QUOTES.test(c)) c = '"';
  else if (DASHES.test(c)) c = "-";
  else if (c === "…") c = "...";
  return c;
}

export type Normalized = { norm: string; map: number[] };

/**
 * Normalise text: NFKC, lowercase, straight quotes, plain hyphens, and every
 * whitespace run collapsed to one space. `map[i]` is the index in the original
 * string of normalised character `i`.
 */
export function normalizeWithMap(input: string): Normalized {
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = true; // drop leading whitespace
  // Iterate by code point so surrogate pairs stay together.
  let i = 0;
  for (const ch of input) {
    const len = ch.length;
    if (/\s/.test(ch)) {
      if (!lastWasSpace) {
        norm += " ";
        map.push(i);
        lastWasSpace = true;
      }
    } else {
      const n = normChar(ch);
      norm += n;
      // one map entry per UTF-16 code unit, so indexes line up with `norm`
      for (let k = 0; k < n.length; k++) map.push(i);
      lastWasSpace = false;
    }
    i += len;
  }
  // drop trailing space
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

export function normalize(input: string): string {
  return normalizeWithMap(input).norm;
}

const EDGE_JUNK = /^[\s"'.,;:!?()\[\]{}]+|[\s"'.,;:!?()\[\]{}]+$/g;

/** Normalise a quote and strip surrounding quote marks and punctuation. */
export function normalizeQuote(quote: string): string {
  return normalize(quote).replace(EDGE_JUNK, "");
}

/**
 * Find a quote in the original text. Returns the [start, end) span in the
 * ORIGINAL string, or null when the quote does not appear exactly
 * (after normalisation). No fuzzy matching: a dropped finding is safer than a
 * wrong one.
 */
export function findQuote(original: string, quote: string): [number, number] | null {
  const q = normalizeQuote(quote);
  if (q.length < 2) return null;
  const { norm, map } = normalizeWithMap(original);
  const idx = norm.indexOf(q);
  if (idx === -1) return null;
  const start = map[idx];
  const lastOrig = map[idx + q.length - 1];
  // end = index after the last original character (handle surrogate pairs)
  const cp = original.codePointAt(lastOrig) ?? 0;
  const end = lastOrig + (cp > 0xffff ? 2 : 1);
  return [start, end];
}
