import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { addClient, removeClient } from "@/lib/sse";

// GET /api/rooms/[roomSlug]/events — SSE stream for real-time queue updates
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  const { roomSlug } = await params;

  // Resolve room
  const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
  if (!room) {
    return new Response("Ruang tidak ditemukan", { status: 404 });
  }

  const stream = new ReadableStream({
    start(controller) {
      const id = addClient(room.id, controller);

      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode("event: connected\ndata: {}\n\n"));

      // Heartbeat every 15 seconds
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode("event: heartbeat\ndata: {}\n\n"));
        } catch {
          clearInterval(heartbeat);
          removeClient(room.id, id);
        }
      }, 15000);

      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        removeClient(room.id, id);
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
