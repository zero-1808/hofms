import { NextRequest, NextResponse } from "next/server"
import {
  PUBLIC_TOKEN,
  addLog,
  clearLoginAttempts,
  createSession,
  getClientIp,
  getLoginRateLimit,
  getServerConfig,
  isIpBlocked,
  registerFailedLogin,
} from "@/lib/server-store"

// Handles password login, public-mode access, and login rate limiting.
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  const rateLimit = getLoginRateLimit(ip)
  if (rateLimit.blocked) {
    return NextResponse.json(
      {
        error: "Too many failed login attempts. Try again later.",
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      { status: 429 }
    )
  }

  try {
    const body = await request.json()
    const password = String(body?.password || "")
    const config = getServerConfig()

    if (!config.password) {
      addLog({ action: "login", fileName: "", clientIp: ip, details: "Passwordless login (public mode)" })
      return NextResponse.json({ token: PUBLIC_TOKEN, permission: config.permission, passwordRequired: false })
    }

    if (password !== config.password) {
      registerFailedLogin(ip)
      return NextResponse.json({ error: "Invalid password" }, { status: 401 })
    }

    clearLoginAttempts(ip)
    const token = createSession(ip)

    addLog({ action: "login", fileName: "", clientIp: ip, details: "Client login successful" })

    return NextResponse.json({ token, permission: config.permission, passwordRequired: true })
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }
}
