import { NextResponse } from "next/server";
import { setupFlags } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, ...setupFlags() });
}
