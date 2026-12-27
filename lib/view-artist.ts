// Opens an artist profile inside the app shell (single-page app).
// The /artist/[id] route still exists for direct links and SEO.
export function viewArtist(id: string) {
  window.dispatchEvent(
    new CustomEvent("atbriz:view-artist", { detail: { id } })
  );
}
