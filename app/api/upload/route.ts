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

// Accepts uploaded files, resolves the target folder safely, and writes them to disk.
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
    return NextResponse.json({ error: "Write access denied. Server is in read-only mode." }, { status: 403 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get("file") as File
    const targetPath = formData.get("path") as string || config.sharedFolder
    const relativePath = formData.get("relativePath") as string | null
    const conflictStrategy = formData.get("conflictStrategy") as string | null

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 })
    }

    const safePath = resolveSafePath(targetPath)
    if (!safePath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    const strategy: ConflictStrategy = ["error", "overwrite", "keep-both"].includes(conflictStrategy || "")
      ? (conflictStrategy as ConflictStrategy)
      : "error"

    const relativeDir = relativePath ? path.dirname(relativePath) : ""
    const nestedDir = relativeDir && relativeDir !== "." ? path.join(safePath, relativeDir) : safePath
    const safeNestedDir = resolveSafePath(nestedDir)
    if (!safeNestedDir) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    await fs.mkdir(safeNestedDir, { recursive: true })
    let filePath = path.join(safeNestedDir, path.basename(relativePath || file.name))
    const exists = await pathExists(filePath)
    if (exists) {
      if (strategy === "error") {
        return NextResponse.json({ error: `File already exists: ${path.basename(filePath)}` }, { status: 409 })
      }
      if (strategy === "keep-both") {
        filePath = await uniquePath(filePath)
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    await fs.writeFile(filePath, buffer)

    addLog({ action: "upload", fileName: path.basename(filePath), clientIp: ip, details: `Size: ${file.size} bytes` })

    return NextResponse.json({ success: true, fileName: path.basename(filePath), path: filePath })
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 })
  }
}
