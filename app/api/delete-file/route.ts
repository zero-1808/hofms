import { NextRequest, NextResponse } from "next/server"
import { validateSession, getServerConfig, addLog, isIpBlocked, resolveSafePath, getClientIp } from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

// Deletes a file or directory after confirming the request is allowed.
export async function DELETE(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace("Bearer ", "")
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  if (!token || !validateSession(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const config = getServerConfig()
  if (!config.serverRunning) {
    return NextResponse.json({ error: "Server is stopped. Host must start it first." }, { status: 503 })
  }
  if (config.permission === "read-only") {
    return NextResponse.json({ error: "Write access denied" }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { filePath } = body

    if (!filePath) {
      return NextResponse.json({ error: "File path is required" }, { status: 400 })
    }

    const safePath = resolveSafePath(filePath)
    if (!safePath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    const stats = await fs.stat(safePath)
    if (stats.isDirectory()) {
      await fs.rm(safePath, { recursive: true })
    } else {
      await fs.unlink(safePath)
    }

    addLog({ action: "delete", fileName: path.basename(safePath), clientIp: ip })

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 })
  }
}
