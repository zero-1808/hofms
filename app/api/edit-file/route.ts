import { NextRequest, NextResponse } from "next/server"
import { validateSession, getServerConfig, addLog, isIpBlocked, resolveSafePath, getClientIp } from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

// Saves text edits to a file or returns the current contents for the editor UI.
export async function PUT(request: NextRequest) {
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
    const { filePath, content } = body

    if (!filePath) {
      return NextResponse.json({ error: "File path is required" }, { status: 400 })
    }

    const safePath = resolveSafePath(filePath)
    if (!safePath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    await fs.writeFile(safePath, content || "")

    addLog({ action: "edit", fileName: path.basename(safePath), clientIp: ip })

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to edit file" }, { status: 500 })
  }
}

// Reads a file back as UTF-8 text for the in-browser editor.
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
  if (!config.serverRunning) {
    return NextResponse.json({ error: "Server is stopped. Host must start it first." }, { status: 503 })
  }
  const filePath = request.nextUrl.searchParams.get("path")

  if (!filePath) {
    return NextResponse.json({ error: "File path is required" }, { status: 400 })
  }

  const safePath = resolveSafePath(filePath)
  if (!safePath) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 })
  }

  try {
    const content = await fs.readFile(safePath, "utf-8")
    return NextResponse.json({ content, fileName: path.basename(safePath) })
  } catch {
    return NextResponse.json({ error: "Failed to read file" }, { status: 500 })
  }
}
