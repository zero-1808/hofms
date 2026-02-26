import path from "path"
import { NextRequest, NextResponse } from "next/server"
import { getServerConfig, setServerPassword, updateConfig } from "@/lib/server-store"

export async function POST(request: NextRequest) {
  try {
    const current = getServerConfig()
    if (current.password) {
      return NextResponse.json({ error: "Setup already completed" }, { status: 409 })
    }

    const body = await request.json()
    const password = (body?.password || "").trim()
    const sharedFolderInput = (body?.sharedFolder || "").trim()
    const permission = body?.permission === "read-only" ? "read-only" : "full-access"

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 })
    }

    const sharedFolder = sharedFolderInput ? path.resolve(sharedFolderInput) : current.sharedFolder

    setServerPassword(password)
    updateConfig({
      sharedFolder,
      permission,
      serverRunning: true,
    })

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to initialize setup" }, { status: 500 })
  }
}
