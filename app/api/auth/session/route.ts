import { NextRequest, NextResponse } from "next/server";
import { HANDOFF_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

// POST → one-time pickup of the token obtained in /api/auth/callback
export async function POST(req: NextRequest) {
  const raw = req.cookies.get(HANDOFF_COOKIE)?.value;
  if (!raw) {
    return NextResponse.json({ error: "Нэвтрэлтийн мэдээлэл олдсонгүй. Дахин нэвтэрнэ үү." }, { status: 404 });
  }
  let payload: { token: string; expiresIn: number };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Нэвтрэлтийн мэдээлэл буруу" }, { status: 400 });
  }
  const res = NextResponse.json({ accessToken: payload.token, expiresIn: payload.expiresIn });
  res.cookies.set(HANDOFF_COOKIE, "", { path: "/api/auth/session", maxAge: 0 });
  return res;
}
