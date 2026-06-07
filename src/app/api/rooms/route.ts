import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/rooms — list all rooms
export async function GET() {
  try {
    const rooms = await prisma.room.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        _count: { select: { songs: true } },
      },
    });
    return NextResponse.json(rooms);
  } catch (error) {
    console.error("GET /api/rooms error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/rooms — create a new room
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { slug, name, pin } = body;

    if (!slug || !name) {
      return NextResponse.json(
        { error: "slug dan name wajib diisi" },
        { status: 400 }
      );
    }

    // Validate slug: lowercase, hyphens, no spaces
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug)) {
      return NextResponse.json(
        { error: "Slug hanya boleh huruf kecil, angka, dan tanda hubung. Minimal 3 karakter." },
        { status: 400 }
      );
    }

    // Validate pin: 4-6 digits if provided
    const pinValue = pin?.trim() || null;
    if (pinValue && !/^\d{4,6}$/.test(pinValue)) {
      return NextResponse.json(
        { error: "PIN harus 4-6 digit angka" },
        { status: 400 }
      );
    }

    const existing = await prisma.room.findUnique({ where: { slug } });
    if (existing) {
      return NextResponse.json(
        { error: "Slug sudah digunakan" },
        { status: 409 }
      );
    }

    const room = await prisma.room.create({
      data: { slug, name, pin: pinValue },
    });

    return NextResponse.json(room, { status: 201 });
  } catch (error) {
    console.error("POST /api/rooms error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
