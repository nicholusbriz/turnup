type SearchableTrack = {
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
};

export function matchesTrackSearch(track: SearchableTrack, query: string): boolean {
  const searchTerm = query.trim().toLowerCase();
  if (!searchTerm) return true;

  return (
    track.title.toLowerCase().includes(searchTerm) ||
    (track.artist ?? "").toLowerCase().includes(searchTerm) ||
    (track.bpm != null && String(track.bpm).includes(searchTerm)) ||
    (track.key ?? "").toLowerCase().includes(searchTerm)
  );
}
