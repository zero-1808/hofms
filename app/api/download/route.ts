import { NextRequest, NextResponse } from "next/server"
import { validateSession, getServerConfig, addLog, isIpBlocked, resolveSafePath, getClientIp } from "@/lib/server-store"
import fs from "fs/promises"
import path from "path"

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
  const disposition = request.nextUrl.searchParams.get("disposition") === "inline" ? "inline" : "attachment"

  if (!filePath) {
    return NextResponse.json({ error: "File path is required" }, { status: 400 })
  }

  const safePath = resolveSafePath(filePath)
  if (!safePath) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 })
  }

  try {
    const buffer = await fs.readFile(safePath)
    const fileName = path.basename(safePath)
    const ext = path.extname(fileName).toLowerCase()

    const mimeTypes: Record<string, string> = {
      ".txt": "text/plain",
      ".md": "text/markdown",
      ".csv": "text/csv",
      ".json": "application/json",
      ".html": "text/html",
      ".css": "text/css",
      ".js": "application/javascript",
      ".ts": "text/plain",
      ".xml": "application/xml",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
      ".pdf": "application/pdf",
      ".zip": "application/zip",
      ".mp3": "audio/mpeg",
      ".wav": "audio/wav",
      ".mp4": "video/mp4",
      ".mov": "video/quicktime",
      ".avi": "video/x-msvideo",
    }

    const contentType = mimeTypes[ext] || "application/octet-stream"

    addLog({ action: "download", fileName, clientIp: ip })

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${disposition}; filename="${fileName}"`,
        "Content-Length": buffer.length.toString(),
      },
    })
  } catch {
    return NextResponse.json({ error: "Failed to download file" }, { status: 500 })
  }
}
