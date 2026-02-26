"use client"

import { useCallback } from "react"
import { useAuth } from "@/components/auth-provider"
import useSWR from "swr"
import {
  Server,
  Users,
  Shield,
  ShieldOff,
  Activity,
  Ban,
  Unlock,
  Download,
  Monitor,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { toast } from "sonner"

interface ConnectedDevice {
  ip: string
  connectedAt: string
  lastActivity: string
  userAgent: string
}

interface ServerStatus {
  serverRunning: boolean
  port: number
  sharedFolder: string
  permission: string
  blockedIps: string[]
  connectedDevices: ConnectedDevice[]
  deviceCount: number
}

export function HostDashboard() {
  const { token } = useAuth()

  const fetcher = useCallback(
    (url: string) =>
      fetch(url, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
    [token]
  )

  const { data: status, mutate: mutateStatus } = useSWR<ServerStatus>(
    token ? "/api/server-status" : null,
    fetcher,
    { refreshInterval: 5000 }
  )

  const isFullAccess = status?.permission === "full-access"

  async function togglePermission(checked: boolean) {
    const permission = checked ? "full-access" : "read-only"
    try {
      await fetch("/api/set-permission", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ permission }),
      })
      mutateStatus()
      toast.success(`Permissions set to ${permission}`)
    } catch {
      toast.error("Failed to update permissions")
    }
  }

  async function handleBlockIp(ip: string) {
    try {
      await fetch("/api/block-ip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetIp: ip }),
      })
      mutateStatus()
      toast.success(`Blocked IP: ${ip}`)
    } catch {
      toast.error("Failed to block IP")
    }
  }

  async function handleUnblockIp(ip: string) {
    try {
      await fetch("/api/block-ip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetIp: ip, action: "unblock" }),
      })
      mutateStatus()
      toast.success(`Unblocked IP: ${ip}`)
    } catch {
      toast.error("Failed to unblock IP")
    }
  }

  async function handleExportLogs() {
    try {
      const res = await fetch("/api/export-logs", {
        headers: { Authorization: `Bearer ${token}` },
      })
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `activity-logs-${new Date().toISOString().split("T")[0]}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Logs exported successfully")
    } catch {
      toast.error("Failed to export logs")
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Status Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Server className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Server Status</p>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                <p className="font-semibold text-card-foreground">Running</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Monitor className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Port</p>
              <p className="font-semibold text-card-foreground">{status?.port || "3000"}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Connected Devices</p>
              <p className="font-semibold text-card-foreground">{status?.deviceCount || 0}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 pt-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              {isFullAccess ? (
                <Shield className="h-5 w-5 text-primary" />
              ) : (
                <ShieldOff className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Permission</p>
              <Badge variant={isFullAccess ? "default" : "secondary"}>
                {isFullAccess ? "Full Access" : "Read Only"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Permissions & Info */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-card-foreground">Server Configuration</CardTitle>
            <CardDescription>Manage access and permissions for connected clients</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="permission-toggle" className="text-sm font-medium text-card-foreground">
                  Full Access Mode
                </Label>
                <p className="text-xs text-muted-foreground">
                  Allow clients to upload, edit, and delete files
                </p>
              </div>
              <Switch
                id="permission-toggle"
                checked={isFullAccess}
                onCheckedChange={togglePermission}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium text-card-foreground">Shared Folder</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {status?.sharedFolder || "/tmp/hofms-shared"}
                </p>
              </div>
            </div>

            <Button variant="outline" onClick={handleExportLogs} className="w-full">
              <Download className="mr-2 h-4 w-4" />
              Export Activity Logs (CSV)
            </Button>
          </CardContent>
        </Card>

        {/* Connected Devices */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base text-card-foreground">Connected Devices</CardTitle>
                <CardDescription>{status?.deviceCount || 0} active connections</CardDescription>
              </div>
              <Activity className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            {status?.connectedDevices && status.connectedDevices.length > 0 ? (
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>IP Address</TableHead>
                      <TableHead className="hidden sm:table-cell">Last Activity</TableHead>
                      <TableHead className="w-20">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {status.connectedDevices.map((device) => (
                      <TableRow key={device.ip}>
                        <TableCell className="font-mono text-sm text-card-foreground">
                          {device.ip}
                        </TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                          {new Date(device.lastActivity).toLocaleTimeString()}
                        </TableCell>
                        <TableCell>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive-foreground hover:bg-destructive/10">
                                <Ban className="h-4 w-4" />
                                <span className="sr-only">Block IP</span>
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Block this device?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will disconnect and block {device.ip} from accessing the server.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleBlockIp(device.ip)}>
                                  Block
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Users className="mb-2 h-8 w-8 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">No devices connected</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Blocked IPs */}
      {status?.blockedIps && status.blockedIps.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-card-foreground">Blocked IPs</CardTitle>
            <CardDescription>Devices that are denied access</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {status.blockedIps.map((ip) => (
                <div
                  key={ip}
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-1.5"
                >
                  <span className="font-mono text-sm text-card-foreground">{ip}</span>
                  <button
                    onClick={() => handleUnblockIp(ip)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span className="sr-only">Unblock {ip}</span>
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
