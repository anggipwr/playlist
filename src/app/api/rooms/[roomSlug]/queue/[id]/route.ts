import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { updateStatusSchema } from "@/lib/validation";
import { broadcast } from "@/lib/sse";
import { z } from "zod";

const moveSchema = z.object({
  action: z.literal("move-to-top"),
});

// PATCH /api/rooms/[roomSlug]/queue/[id] — update song status or move-to-top
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string; id: string }> }
) {
  try {
    const { roomSlug, id } = await params;

    // Verify room exists
    const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    const body = await req.json();

    // Handle move-to-top action
    const moveParsed = moveSchema.safeParse(body);
    if (moveParsed.success) {
      const song = await prisma.song.update({
        where: { id, roomId: room.id },
        data: { createdAt: new Date(0) },
      });
      broadcast(room.id, "queue-updated", { action: "moved", song });
      return NextResponse.json(song);
    }

    const parsed = updateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Status tidak valid" },
        { status: 400 }
      );
    }

    const { status } = parsed.data;

    // If setting to PLAYING, first set any currently PLAYING to PLAYED (in this room)
    if (status === "PLAYING") {
      await prisma.song.updateMany({
        where: { roomId: room.id, status: "PLAYING" },
        data: { status: "PLAYED" },
      });
    }

    const song = await prisma.song.update({
      where: { id, roomId: room.id },
      data: { status },
    });

    broadcast(room.id, "queue-updated", {
      action: status === "PLAYING" ? "now-playing" : "status-changed",
      song,
    });

    return NextResponse.json(song);
  } catch (error) {
    console.error("PATCH /api/rooms/queue error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// DELETE /api/rooms/[roomSlug]/queue/[id] — remove song from queue
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string; id: string }> }
) {
  try {
    const { roomSlug, id } = await params;

    const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    await prisma.song.delete({ where: { id, roomId: room.id } });

    broadcast(room.id, "queue-updated", { action: "removed", id });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/rooms/queue error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
