import { NextResponse } from "next/server"
import { getServerConfig } from "@/lib/server-store"

export async function GET() {
  const config = getServerConfig()
  return NextResponse.json({
    setupRequired: !config.password,
    sharedFolder: config.sharedFolder,
    permission: config.permission,
  })
}
