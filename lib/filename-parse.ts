// Best-effort split of an audio filename into artist/title.
// Heuristic only — fields stay editable so users can correct guesses.

const JUNK_PHRASES = [
  /\bofficial\s+(music\s+|lyric\s+)?(video|audio)\b/gi,
  /\b(music|lyric)\s+video\b/gi,
  /\blyric\s+video\b/gi,
  /\bvisuali[sz]er\b/gi,
  /\baudio\s+only\b/gi,
  /\bofficial\b/gi,
  /\b(hd|4k|8k|uhd|explicit|clean|remaster(?:ed)?|bonus)\b/gi,
];

const titleCase = (v: string) =>
  v ? v.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : v;

export function parseFileName(fileName: string): { title: string; artist: string } {
  let base = fileName.replace(/\.[^.]+$/, "");
  // Drop leading track number: "01 - ", "01.", "01_"
  base = base.replace(/^\s*\d{1,3}[\s._-]+/, "");
  // Drop bracketed sections: (…), […], {…}
  base = base.replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, " ");
  // Drop junk words/phrases
  for (const pattern of JUNK_PHRASES) base = base.replace(pattern, " ");
  base = base
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-–—|]+|[\s\-–—|]+$/g, "")
    .trim();
  if (!base) return { title: "", artist: "" };

  // Split on dashes that have at least one adjacent space ("A - B", "A -B", "A- B")
  // so hyphenated words like "Hip-Hop" survive.
  const parts = base
    .split(/\s+-\s*|\s+-|--\s*|\s+–\s*|\s+—\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return { title: titleCase(base), artist: "" };
  }

  const [artist, ...rest] = parts;
  // Title = longest remaining segment (drops duplicate/channel-name tails)
  const title = rest.reduce((a, b) => (b.length > a.length ? b : a), rest[0]);
  // Keep artist casing as-is (stylized names like "TONKAKA" survive)
  return { title: titleCase(title), artist };
}
