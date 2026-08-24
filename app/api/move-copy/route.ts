import { NextRequest, NextResponse } from "next/server"
import { validateSession, getServerConfig, addLog, isIpBlocked, resolveSafePath, getClientIp } from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

type ConflictStrategy = "error" | "overwrite" | "keep-both"
type Operation = "move" | "copy"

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

// Moves or copies multiple items into a destination folder in a single request.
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
    const { paths, destinationPath, operation, conflictStrategy } = body as {
      paths: string[]
      destinationPath: string
      operation: Operation
      conflictStrategy?: ConflictStrategy
    }

    if (!Array.isArray(paths) || paths.length === 0 || !destinationPath) {
      return NextResponse.json({ error: "paths and destinationPath are required" }, { status: 400 })
    }
    if (!["move", "copy"].includes(operation)) {
      return NextResponse.json({ error: "Invalid operation" }, { status: 400 })
    }

    const strategy: ConflictStrategy = ["error", "overwrite", "keep-both"].includes(conflictStrategy || "")
      ? (conflictStrategy as ConflictStrategy)
      : "error"

    const safeDestinationPath = resolveSafePath(destinationPath)
    if (!safeDestinationPath) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    const results: Array<{ source: string; destination?: string; success: boolean; error?: string }> = []
    for (const sourcePath of paths) {
      const safeSourcePath = resolveSafePath(sourcePath)
      if (!safeSourcePath) {
        results.push({ source: sourcePath, success: false, error: "Access denied" })
        continue
      }

      try {
        let targetPath = path.join(safeDestinationPath, path.basename(safeSourcePath))
        const safeTargetPath = resolveSafePath(targetPath)
        if (!safeTargetPath) {
          results.push({ source: sourcePath, success: false, error: "Invalid destination" })
          continue
        }
        targetPath = safeTargetPath

        const exists = await pathExists(targetPath)
        if (exists) {
          if (strategy === "error") {
            results.push({ source: sourcePath, success: false, error: "Target exists" })
            continue
          }
          if (strategy === "overwrite") {
            await fs.rm(targetPath, { recursive: true, force: true })
          } else {
            targetPath = await uniquePath(targetPath)
          }
        }

        if (operation === "move") {
          await fs.rename(safeSourcePath, targetPath)
          addLog({ action: "rename", fileName: `${path.basename(safeSourcePath)} -> ${path.basename(targetPath)}`, clientIp: ip })
        } else {
          const stats = await fs.stat(safeSourcePath)
          if (stats.isDirectory()) {
            await fs.cp(safeSourcePath, targetPath, { recursive: true })
          } else {
            await fs.copyFile(safeSourcePath, targetPath)
          }
          addLog({ action: "create", fileName: path.basename(targetPath), clientIp: ip, details: "Copied file/folder" })
        }

        results.push({ source: sourcePath, destination: targetPath, success: true })
      } catch {
        results.push({ source: sourcePath, success: false, error: "Operation failed" })
      }
    }

    const successCount = results.filter((r) => r.success).length
    const failedCount = results.length - successCount
    return NextResponse.json({ successCount, failedCount, results })
  } catch {
    return NextResponse.json({ error: "Failed to process operation" }, { status: 500 })
  }
}
