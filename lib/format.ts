// "song NAME mix" -> "Song Name Mix" — every word capitalized
export const titleCase = (v: string) =>
  v
    ? v
        .toLowerCase()
        .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
    : v;

export const upperCase = (v: string) => (v ? v.toUpperCase() : v);

// Normalize tempo: 130 and below saved as-is,
// above 130 -> halve, below 65 -> double (160->80, 131->66, 60->120)
export const normalizeBpm = (bpm: number) => {
  let b = bpm;
  while (b > 130) b /= 2;
  while (b < 65) b *= 2;
  return Math.round(b);
};
