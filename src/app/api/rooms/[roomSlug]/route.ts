import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/rooms/[roomSlug] — check room info (hasPin, no pin value exposed)
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  try {
    const { roomSlug } = await params;
    const room = await prisma.room.findUnique({
      where: { slug: roomSlug },
      select: { slug: true, name: true, pin: true },
    });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }
    return NextResponse.json({
      slug: room.slug,
      name: room.name,
      hasPin: !!room.pin,
    });
  } catch (error) {
    console.error("GET /api/rooms error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/rooms/[roomSlug]/verify — verify host PIN
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  try {
    const { roomSlug } = await params;
    const body = await req.json();
    const { pin } = body;

    const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    if (!room.pin) {
      // Room has no PIN — access granted
      return NextResponse.json({ valid: true });
    }

    if (pin === room.pin) {
      return NextResponse.json({ valid: true });
    }

    return NextResponse.json({ valid: false, error: "PIN salah" }, { status: 401 });
  } catch (error) {
    console.error("POST /api/rooms/verify error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// PATCH /api/rooms/[roomSlug] — update room name or pin
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  try {
    const { roomSlug } = await params;
    const body = await req.json();
    const { name, pin } = body;

    const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    const data: Record<string, any> = {};
    if (name !== undefined) data.name = name;
    if (pin !== undefined) {
      if (pin === "" || pin === null) {
        data.pin = null;
      } else if (/^\d{4,6}$/.test(pin)) {
        data.pin = pin;
      } else {
        return NextResponse.json({ error: "PIN harus 4-6 digit atau kosong" }, { status: 400 });
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Tidak ada data yang diubah" }, { status: 400 });
    }

    const updated = await prisma.room.update({
      where: { slug: roomSlug },
      data,
      select: { slug: true, name: true, pin: true },
    });

    return NextResponse.json({
      slug: updated.slug,
      name: updated.name,
      hasPin: !!updated.pin,
    });
  } catch (error) {
    console.error("PATCH /api/rooms error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// DELETE /api/rooms/[roomSlug] — delete a room and all its songs
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ roomSlug: string }> }
) {
  try {
    const { roomSlug } = await params;

    const room = await prisma.room.findUnique({ where: { slug: roomSlug } });
    if (!room) {
      return NextResponse.json({ error: "Ruang tidak ditemukan" }, { status: 404 });
    }

    await prisma.room.delete({ where: { slug: roomSlug } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/rooms error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
