import { NextRequest, NextResponse } from "next/server"
import { validateSession, getServerConfig, addLog, isIpBlocked, resolveSafePath, getClientIp } from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

type ConflictStrategy = "error" | "overwrite" | "keep-both"

// Checks whether a folder path already exists before deciding how to handle conflicts.
async function pathExists(folderPath: string): Promise<boolean> {
  try {
    await fs.access(folderPath)
    return true
  } catch {
    return false
  }
}

// Builds a non-colliding folder path by appending an incrementing suffix.
async function uniqueFolderPath(folderPath: string): Promise<string> {
  let candidate = folderPath
  let index = 1
  while (await pathExists(candidate)) {
    candidate = `${folderPath} (${index})`
    index += 1
  }
  return candidate
}

// Creates a folder inside the shared area with optional conflict handling.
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
    const { folderName, targetPath, conflictStrategy } = body

    if (!folderName) {
      return NextResponse.json({ error: "Folder name is required" }, { status: 400 })
    }

    const dir = targetPath || config.sharedFolder
    const safePath = resolveSafePath(dir)
    if (!safePath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    const strategy: ConflictStrategy = ["error", "overwrite", "keep-both"].includes(conflictStrategy)
      ? conflictStrategy
      : "error"

    let folderPath = path.join(safePath, folderName)
    const exists = await pathExists(folderPath)
    if (exists && strategy === "error") {
      return NextResponse.json({ error: "Folder already exists" }, { status: 409 })
    }
    if (exists && strategy === "keep-both") {
      folderPath = await uniqueFolderPath(folderPath)
    }
    await fs.mkdir(folderPath, { recursive: true })

    addLog({ action: "create", fileName: path.basename(folderPath), clientIp: ip, details: "Created folder" })

    return NextResponse.json({ success: true, folderName: path.basename(folderPath), path: folderPath })
  } catch {
    return NextResponse.json({ error: "Failed to create folder" }, { status: 500 })
  }
}
