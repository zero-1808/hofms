import { NextRequest, NextResponse } from "next/server"
import { getAllLogs, isIpBlocked, validateSession, getClientIp } from "@/lib/server-store"

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace("Bearer ", "")
  const ip = getClientIp(request.headers.get("x-forwarded-for"), request.headers.get("x-real-ip"))

  if (isIpBlocked(ip)) {
    return NextResponse.json({ error: "IP blocked" }, { status: 403 })
  }

  if (!token || !validateSession(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const logs = getAllLogs()
  const csv = [
    "Timestamp,Action,File Name,Client IP,Details",
    ...logs.map(
      (log) =>
        `"${log.timestamp}","${log.action}","${log.fileName}","${log.clientIp}","${log.details || ""}"`
    ),
  ].join("\n")

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="activity-logs-${new Date().toISOString().split("T")[0]}.csv"`,
    },
  })
}
