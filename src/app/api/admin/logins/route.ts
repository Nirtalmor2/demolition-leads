// GET /api/admin/logins — 100 הכניסות האחרונות (מוגן ע"י ה-session ב-proxy).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const logins = await prisma.loginEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, name: true, success: true, createdAt: true },
    });
    return NextResponse.json({ logins });
  } catch (error) {
    console.error("Failed to load logins", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}
