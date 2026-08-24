import { NextRequest, NextResponse } from "next/server"
import {
  validateSession,
  getServerConfig,
  addLog,
  trackDevice,
  isIpBlocked,
  resolveSafePath,
  getClientIp,
  isAllDrivesMode,
  DRIVES_ROOT,
} from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

// Ensures the backing shared folder exists before reading from it.
async function ensureSharedFolder() {
  if (isAllDrivesMode()) return
  const config = getServerConfig()
  try {
    await fs.access(config.sharedFolder)
  } catch {
    await fs.mkdir(config.sharedFolder, { recursive: true })
  }
}

// Lists the current directory or the available drives in all-drives mode.
export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace("Bearer ", "")
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))
  const userAgent = request.headers.get("user-agent") || "unknown"

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  if (!token || !validateSession(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  trackDevice(ip, userAgent)
  const config = getServerConfig()
  if (!config.serverRunning) {
    return NextResponse.json({ error: "Server is stopped. Host must start it first." }, { status: 503 })
  }
  await ensureSharedFolder()

  const allDrivesMode = isAllDrivesMode()
  const requestedPath = request.nextUrl.searchParams.get("path") || (allDrivesMode ? DRIVES_ROOT : config.sharedFolder)
  const safePath = resolveSafePath(requestedPath)
  if (!safePath) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 })
  }

  try {
    if (safePath === DRIVES_ROOT) {
      const drives = await listWindowsDrives()
      return NextResponse.json({
        files: drives.map((drive) => ({
          name: drive,
          type: "directory",
          size: 0,
          modified: new Date().toISOString(),
          path: drive,
          isDirectory: true,
        })),
        currentPath: DRIVES_ROOT,
        parentPath: null,
        rootPath: DRIVES_ROOT,
      })
    }

    const items = await fs.readdir(safePath, { withFileTypes: true })
    const files = await Promise.all(
      items.map(async (item) => {
        const fullPath = path.join(safePath, item.name)
        try {
          const stats = await fs.stat(fullPath)
          return {
            name: item.name,
            type: item.isDirectory() ? "directory" : getFileType(item.name),
            size: item.isDirectory() ? 0 : stats.size,
            modified: stats.mtime.toISOString(),
            path: fullPath,
            isDirectory: item.isDirectory(),
          }
        } catch {
          return null
        }
      })
    )

    const rootPath = allDrivesMode ? DRIVES_ROOT : config.sharedFolder
    const parentPath = allDrivesMode
      ? (isDriveRoot(safePath) ? DRIVES_ROOT : path.dirname(safePath))
      : (safePath === config.sharedFolder ? null : path.dirname(safePath))
    const logPath = allDrivesMode ? safePath : safePath.replace(config.sharedFolder, "/")
    addLog({ action: "browse", fileName: logPath, clientIp: ip })

    return NextResponse.json({
      files: files.filter(Boolean),
      currentPath: safePath,
      parentPath,
      rootPath,
    })
  } catch {
    return NextResponse.json({ error: "Failed to read directory" }, { status: 500 })
  }
}

// Recognizes a Windows drive root so navigation can treat it like a folder boundary.
function isDriveRoot(targetPath: string): boolean {
  return /^[A-Za-z]:\\?$/.test(targetPath)
}

// Returns only drives that actually exist on the host machine.
async function listWindowsDrives(): Promise<string[]> {
  const drives: string[] = []
  for (let i = 65; i <= 90; i += 1) {
    const drive = `${String.fromCharCode(i)}:\\`
    try {
      await fs.access(drive)
      drives.push(drive)
    } catch {
      // Skip non-existing drives
    }
  }
  return drives
}

// Maps file extensions to the simple content type labels used by the UI.
function getFileType(filename: string): string {
  const ext = path.extname(filename).toLowerCase()
  const types: Record<string, string> = {
    ".txt": "text",
    ".md": "text",
    ".csv": "text",
    ".json": "text",
    ".html": "text",
    ".css": "text",
    ".js": "text",
    ".ts": "text",
    ".xml": "text",
    ".yaml": "text",
    ".yml": "text",
    ".png": "image",
    ".jpg": "image",
    ".jpeg": "image",
    ".gif": "image",
    ".svg": "image",
    ".webp": "image",
    ".pdf": "pdf",
    ".zip": "archive",
    ".tar": "archive",
    ".gz": "archive",
    ".mp3": "audio",
    ".wav": "audio",
    ".mp4": "video",
    ".avi": "video",
    ".doc": "document",
    ".docx": "document",
    ".xls": "spreadsheet",
    ".xlsx": "spreadsheet",
  }
  return types[ext] || "file"
}
