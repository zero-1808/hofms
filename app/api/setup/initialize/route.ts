import { NextRequest, NextResponse } from "next/server"
import { getServerConfig, setServerPassword, updateConfig } from "@/lib/server-store"

export async function POST(request: NextRequest) {
  try {
    const config = getServerConfig()
    if (config.password) {
      return NextResponse.json({ error: "Setup already completed" }, { status: 409 })
    }

    const body = await request.json()
    const password = String(body?.password || "").trim()
    const permissionRaw = body?.permission

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 })
    }

    const permission: "read-only" | "full-access" =
      permissionRaw === "read-only" ? "read-only" : "full-access"

    setServerPassword(password)
    updateConfig({ permission })

    return NextResponse.json({ success: true, setupRequired: false, permission })
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }
}