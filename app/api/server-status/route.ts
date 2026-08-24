import { NextRequest, NextResponse } from "next/server"
import {
  validateSession,
  getServerConfig,
  getConnectedDevices,
  isIpBlocked,
  getClientIp,
  getPreferredHostIp,
} from "@/lib/server-store"

// Exposes the current server state and reachable host address to the dashboard.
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
  const devices = getConnectedDevices()

  return NextResponse.json({
    serverRunning: config.serverRunning,
    port: config.port,
    hostIp: getPreferredHostIp(),
    sharedFolder: config.sharedFolder,
    permission: config.permission,
    blockedIps: config.blockedIps,
    connectedDevices: devices,
    deviceCount: devices.length,
  })
}
