import { NextRequest, NextResponse } from "next/server"
import {
  getServerConfig,
  createSession,
  addLog,
  trackDevice,
  isIpBlocked,
  getClientIp,
  getLoginRateLimit,
  registerFailedLogin,
  clearLoginAttempts,
} from "@/lib/server-store"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { password } = body
    const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))
    const userAgent = request.headers.get("user-agent") || "unknown"

    if (isIpBlocked(ip)) {
      return NextResponse.json({ error: "IP address is blocked" }, { status: 403 })
    }

    const limit = getLoginRateLimit(ip)
    if (limit.blocked) {
      return NextResponse.json(
        { error: `Too many failed login attempts. Try again in ${limit.retryAfterSeconds}s` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      )
    }

    const config = getServerConfig()
    if (!config.password) {
      return NextResponse.json({ error: "Server password is not configured" }, { status: 503 })
    }

    if (password !== config.password) {
      registerFailedLogin(ip)
      addLog({ action: "login", fileName: "", clientIp: ip, details: "Failed login attempt" })
      return NextResponse.json({ error: "Invalid password" }, { status: 401 })
    }

    clearLoginAttempts(ip)
    const token = createSession(ip)
    trackDevice(ip, userAgent)
    addLog({ action: "login", fileName: "", clientIp: ip, details: "Successful login" })

    return NextResponse.json({
      token,
      permission: config.permission,
      sharedFolder: config.sharedFolder,
    })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
