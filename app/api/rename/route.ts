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

// Builds a non-colliding destination path by appending an incrementing suffix.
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

// Renames a file or folder while enforcing the shared-folder boundary.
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
    const { oldPath, newName, conflictStrategy } = body

    if (!oldPath || !newName) {
      return NextResponse.json({ error: "Old path and new name are required" }, { status: 400 })
    }

    const safePath = resolveSafePath(oldPath)
    if (!safePath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    const strategy: ConflictStrategy = ["error", "overwrite", "keep-both"].includes(conflictStrategy)
      ? conflictStrategy
      : "error"

    const dir = path.dirname(safePath)
    const initialPath = resolveSafePath(path.join(dir, newName))
    if (!initialPath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }
    let newPath = initialPath
    const exists = await pathExists(newPath)
    if (exists) {
      if (strategy === "error") {
        return NextResponse.json({ error: "Target already exists" }, { status: 409 })
      }
      if (strategy === "overwrite") {
        await fs.rm(newPath, { recursive: true, force: true })
      } else {
        newPath = await uniquePath(newPath)
      }
    }
    await fs.rename(safePath, newPath)

    addLog({ action: "rename", fileName: `${path.basename(safePath)} -> ${newName}`, clientIp: ip })

    return NextResponse.json({ success: true, newPath })
  } catch {
    return NextResponse.json({ error: "Failed to rename" }, { status: 500 })
  }
}
