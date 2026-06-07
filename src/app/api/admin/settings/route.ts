import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/admin/settings — get admin settings (admin_pin)
export async function GET() {
  try {
    const settings = await prisma.setting.findMany();
    const result: Record<string, string> = {};
    settings.forEach((s) => { result[s.key] = s.value; });
    return NextResponse.json(result);
  } catch (error) {
    console.error("GET /api/admin/settings error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/admin/settings — update admin settings (key: admin_pin)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { admin_pin } = body;

    if (admin_pin !== undefined) {
      if (!/^\d{4,6}$/.test(admin_pin)) {
        return NextResponse.json(
          { error: "PIN admin harus 4-6 digit angka" },
          { status: 400 }
        );
      }
      await prisma.setting.upsert({
        where: { key: "admin_pin" },
        update: { value: admin_pin },
        create: { key: "admin_pin", value: admin_pin },
      });
    }

    return NextResponse.json({ success: true, admin_pin });
  } catch (error) {
    console.error("POST /api/admin/settings error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
