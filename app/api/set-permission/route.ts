import { NextRequest, NextResponse } from "next/server"
import { validateSession, updateConfig, getServerConfig, isIpBlocked, getClientIp } from "@/lib/server-store"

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
    const { permission } = body

    if (!["read-only", "full-access"].includes(permission)) {
      return NextResponse.json({ error: "Invalid permission value" }, { status: 400 })
    }

    updateConfig({ permission })
    return NextResponse.json({ success: true, permission })
  } catch {
    return NextResponse.json({ error: "Failed to update permissions" }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace("Bearer ", "")
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  if (!token || !validateSession(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const config = getServerConfig()
  return NextResponse.json({ permission: config.permission })
}
