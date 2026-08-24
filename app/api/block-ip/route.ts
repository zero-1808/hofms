import { NextRequest, NextResponse } from "next/server"
import { validateSession, blockIp, unblockIp, isIpBlocked, getClientIp } from "@/lib/server-store"

// Adds or removes an IP from the server block list.
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace("Bearer ", "")
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  if (!token || !validateSession(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { targetIp, action } = body

    if (!targetIp) {
      return NextResponse.json({ error: "Target IP is required" }, { status: 400 })
    }

    if (action === "unblock") {
      unblockIp(targetIp)
      return NextResponse.json({ success: true, message: `IP ${targetIp} unblocked` })
    }

    blockIp(targetIp)
    return NextResponse.json({ success: true, message: `IP ${targetIp} blocked` })
  } catch {
    return NextResponse.json({ error: "Failed to update block list" }, { status: 500 })
  }
}
