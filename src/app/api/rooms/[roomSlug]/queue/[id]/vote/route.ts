import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { broadcast } from "@/lib/sse";

// POST /api/rooms/[roomSlug]/queue/[id]/vote — toggle vote
// Body: { clientId: string }
// If not yet voted → add vote (+1). If already voted → remove vote (-1).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string; id: string }> }
) {
  try {
    const { roomSlug, id: songId } = await params;

    // Verify room exists
    const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    // Verify song exists in this room
    const song = await prisma.song.findUnique({
      where: { id: songId, roomId: room.id },
    });
    if (!song) {
      return NextResponse.json({ error: "Lagu tidak ditemukan" }, { status: 404 });
    }

    // Parse clientId
    let clientId: string;
    try {
      const body = await req.json();
      clientId = body.clientId;
    } catch {
      return NextResponse.json({ error: "clientId wajib diisi" }, { status: 400 });
    }

    if (!clientId || typeof clientId !== "string" || clientId.length < 4) {
      return NextResponse.json(
        { error: "clientId tidak valid" },
        { status: 400 }
      );
    }

    // Try to create vote (toggle logic)
    try {
      await prisma.vote.create({
        data: { songId, clientId },
      });

      // Increment votes counter
      const updated = await prisma.song.update({
        where: { id: songId },
        data: { votes: { increment: 1 } },
      });

      broadcast(room.id, "queue-updated", {
        action: "voted",
        songId,
        votes: updated.votes,
        clientId,
      });

      return NextResponse.json({
        action: "voted",
        votes: updated.votes,
      });
    } catch (createError: any) {
      // Unique constraint violation → already voted, so unvote
      if (createError?.code === "P2002") {
        await prisma.vote.delete({
          where: { songId_clientId: { songId, clientId } },
        });

        const updated = await prisma.song.update({
          where: { id: songId },
          data: { votes: { decrement: 1 } },
        });

        broadcast(room.id, "queue-updated", {
          action: "unvoted",
          songId,
          votes: updated.votes,
          clientId,
        });

        return NextResponse.json({
          action: "unvoted",
          votes: updated.votes,
        });
      }

      throw createError;
    }
  } catch (error) {
    console.error("POST /api/rooms/queue/vote error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// GET /api/rooms/[roomSlug]/queue/[id]/vote — check if a client has voted
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string; id: string }> }
) {
  try {
    const { id: songId } = await params;
    const clientId = req.nextUrl.searchParams.get("clientId");

    if (!clientId) {
      return NextResponse.json({ voted: false });
    }

    const vote = await prisma.vote.findUnique({
      where: { songId_clientId: { songId, clientId } },
    });

    return NextResponse.json({ voted: !!vote });
  } catch (error) {
    console.error("GET /api/rooms/queue/vote error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
