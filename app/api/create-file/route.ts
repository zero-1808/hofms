import { NextRequest, NextResponse } from "next/server"
import { validateSession, getServerConfig, addLog, isIpBlocked, resolveSafePath, getClientIp } from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

type ConflictStrategy = "error" | "overwrite" | "keep-both"

// Checks whether a file path already exists before deciding how to handle conflicts.
async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

// Builds a non-colliding filename by appending an incrementing suffix.
async function uniquePath(filePath: string): Promise<string> {
  const dir = path.dirname(filePath)
  const ext = path.extname(filePath)
  const base = path.basename(filePath, ext)
  let index = 1
  let candidate = filePath
  while (await pathExists(candidate)) {
    candidate = path.join(dir, `${base} (${index})${ext}`)
    index += 1
  }
  return candidate
}

// Accepts a new file name and optional content, then writes the file into the shared area.
export async function POST(request: NextRequest) {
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
    const { fileName, content, targetPath, conflictStrategy } = body

    if (!fileName) {
      return NextResponse.json({ error: "File name is required" }, { status: 400 })
    }

    const dir = targetPath || config.sharedFolder
    const safePath = resolveSafePath(dir)
    if (!safePath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    const strategy: ConflictStrategy = ["error", "overwrite", "keep-both"].includes(conflictStrategy)
      ? conflictStrategy
      : "error"

    let filePath = path.join(safePath, fileName)
    const exists = await pathExists(filePath)
    if (exists) {
      if (strategy === "error") {
        return NextResponse.json({ error: "File already exists" }, { status: 409 })
      }
      if (strategy === "keep-both") {
        filePath = await uniquePath(filePath)
      }
    }

    await fs.writeFile(filePath, content || "")

    addLog({ action: "create", fileName: path.basename(filePath), clientIp: ip })

    return NextResponse.json({ success: true, fileName: path.basename(filePath), path: filePath })
  } catch {
    return NextResponse.json({ error: "Failed to create file" }, { status: 500 })
  }
}
