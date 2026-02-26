import { NextRequest, NextResponse } from "next/server"
import { validateSession, getAllLogs, isIpBlocked, getClientIp } from "@/lib/server-store"

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace("Bearer ", "")
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  if (!token || !validateSession(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const logs = getAllLogs()
  return NextResponse.json({ logs })
}
