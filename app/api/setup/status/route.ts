import { NextResponse } from "next/server"
import { getServerConfig } from "@/lib/server-store"

export async function GET() {
  const config = getServerConfig()
  const setupRequired = !config.password
  return NextResponse.json({ setupRequired })
}