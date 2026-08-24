import { NextRequest, NextResponse } from "next/server"
import { validateSession, setServerRunning, isIpBlocked, getClientIp, addLog } from "@/lib/server-store"

// Starts or stops the shared file server and records the action for audit logs.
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
    const action = body?.action === "stop" ? "stop" : "start"
    const next = setServerRunning(action === "start")
    addLog({ action: "browse", fileName: "", clientIp: ip, details: `Server ${action}ed` })
    return NextResponse.json({ success: true, serverRunning: next.serverRunning })
  } catch {
    return NextResponse.json({ error: "Failed to update server state" }, { status: 500 })
  }
}

