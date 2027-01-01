import { connection, NextResponse } from "next/server";
import { getArtistWithTracks } from "@/lib/artist";
import { getReadSasUrl } from "@/lib/azure";

type Ctx = { params: Promise<{ id: string }> };

// Public artist profile + their tracks, consumed by the in-app artist view.
// Super-admin profiles expose the full catalog; artists see only their uploads.
export async function GET(_req: Request, ctx: Ctx) {
  await connection();
  try {
    const { id } = await ctx.params;
    const result = await getArtistWithTracks(id);
    if (!result) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const { artist, tracks } = result;

    return NextResponse.json({
      artist: {
        id: String(artist._id),
        djName: artist.djName || "Artist",
        bio: artist.bio || "",
        genre: artist.genre || "",
        location: artist.location || "",
        avatarUrl: artist.avatarUrl || "",
        verified: Boolean(artist.verified),
        isAdmin: result.isAdmin,
        createdAt:
          artist.createdAt instanceof Date
            ? artist.createdAt.toISOString()
            : artist.createdAt
              ? String(artist.createdAt)
              : undefined,
      },
      tracks: tracks.map((t) => ({
        _id: String(t._id),
        title: t.title,
        artist: t.artist || undefined,
        bpm: t.bpm ?? undefined,
        key: t.key || undefined,
        duration: t.duration ?? undefined,
        playUrl: t.blobName ? getReadSasUrl(t.blobName) : null,
      })),
    });
  } catch (err) {
    console.error("GET /api/artists/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to load artist" },
      { status: 500 }
    );
  }
}
