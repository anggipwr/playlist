import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractYouTubeId, fetchYouTubeTitle } from "@/lib/youtube";
import { addSongSchema } from "@/lib/validation";
import { broadcast } from "@/lib/sse";

// Helper: resolve room by slug
async function getRoom(slug: string) {
  return prisma.room.findUnique({ where: { slug } });
}

// GET /api/rooms/[roomSlug]/queue — list songs in a room
// Default: QUEUED + PLAYING (active queue)
// ?all=1: all songs including PLAYED + SKIPPED (history)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  try {
    const { roomSlug } = await params;
    const room = await getRoom(roomSlug);
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    const showAll = req.nextUrl.searchParams.get("all") === "1";
    const songs = await prisma.song.findMany({
      where: {
        roomId: room.id,
        ...(showAll ? {} : { status: { in: ["QUEUED", "PLAYING"] } }),
      },
      orderBy: { createdAt: showAll ? "desc" : "asc" },
      take: showAll ? 50 : undefined,
    });
    return NextResponse.json(songs);
  } catch (error) {
    console.error("GET /api/rooms/queue error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/rooms/[roomSlug]/queue — add a song to a room
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  try {
    const { roomSlug } = await params;
    const room = await getRoom(roomSlug);
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = addSongSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { url, addedBy } = parsed.data;
    const youtubeId = extractYouTubeId(url);

    if (!youtubeId) {
      return NextResponse.json(
        { error: "Tidak bisa mengekstrak YouTube ID dari link" },
        { status: 400 }
      );
    }

    // Rate limit: max 50 QUEUED songs per room
    const count = await prisma.song.count({
      where: { roomId: room.id, status: "QUEUED" },
    });
    if (count >= 50) {
      return NextResponse.json(
        { error: "Antrean penuh! Maksimal 50 lagu. Tunggu beberapa lagu selesai." },
        { status: 429 }
      );
    }

    // Fetch title from YouTube oEmbed
    const { title, thumbnail } = await fetchYouTubeTitle(youtubeId);

    // Duplicate check: same youtubeId already queued or playing in this room
    const existing = await prisma.song.findFirst({
      where: {
        roomId: room.id,
        youtubeId,
        status: { in: ["QUEUED", "PLAYING"] },
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Lagu ini sudah ada di antrean" },
        { status: 409 }
      );
    }

    const song = await prisma.song.create({
      data: {
        roomId: room.id,
        youtubeId,
        title,
        thumbnail,
        addedBy,
        status: "QUEUED",
      },
    });

    broadcast(room.id, "queue-updated", { action: "added", song });

    return NextResponse.json(song, { status: 201 });
  } catch (error) {
    console.error("POST /api/rooms/queue error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
