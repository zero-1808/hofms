"use client"

import { useCallback } from "react"
import { useAuth } from "@/components/auth-provider"
import useSWR from "swr"
import {
  Download,
  Upload,
  Pencil,
  Trash2,
  LogIn,
  FolderOpen,
  FilePlus,
  ArrowLeftRight,
  Eye,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "sonner"

interface LogEntry {
  id: string
  timestamp: string
  action: string
  fileName: string
  clientIp: string
  details?: string
}

function getActionIcon(action: string) {
  switch (action) {
    case "upload":
      return <Upload className="h-4 w-4 text-primary" />
    case "download":
      return <Download className="h-4 w-4 text-blue-500" />
    case "edit":
      return <Pencil className="h-4 w-4 text-amber-500" />
    case "delete":
      return <Trash2 className="h-4 w-4 text-destructive-foreground" />
    case "login":
      return <LogIn className="h-4 w-4 text-primary" />
    case "browse":
      return <Eye className="h-4 w-4 text-muted-foreground" />
    case "create":
      return <FilePlus className="h-4 w-4 text-primary" />
    case "rename":
      return <ArrowLeftRight className="h-4 w-4 text-amber-500" />
    default:
      return <FolderOpen className="h-4 w-4 text-muted-foreground" />
  }
}

function getActionBadgeVariant(action: string): "default" | "secondary" | "destructive" | "outline" {
  switch (action) {
    case "upload":
    case "create":
      return "default"
    case "delete":
      return "destructive"
    case "login":
    case "browse":
      return "outline"
    default:
      return "secondary"
  }
}

export function ActivityLogs() {
  const { token } = useAuth()

  const fetcher = useCallback(
    (url: string) =>
      fetch(url, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
    [token]
  )

  const { data } = useSWR<{ logs: LogEntry[] }>(
    token ? "/api/logs" : null,
    fetcher,
    { refreshInterval: 5000 }
  )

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

  const logs = data?.logs || []

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base text-card-foreground">Activity Logs</CardTitle>
            <CardDescription>{logs.length} recorded events</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportLogs}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <FolderOpen className="mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No activity recorded yet</p>
            <p className="text-xs text-muted-foreground/60">
              File operations will appear here
            </p>
          </div>
        ) : (
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead className="hidden sm:table-cell">File</TableHead>
                  <TableHead className="hidden md:table-cell">Client IP</TableHead>
                  <TableHead className="hidden lg:table-cell">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell>{getActionIcon(log.action)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <Badge variant={getActionBadgeVariant(log.action)} className="capitalize">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-sm text-card-foreground sm:table-cell max-w-48 truncate">
                      {log.fileName || "--"}
                    </TableCell>
                    <TableCell className="hidden font-mono text-sm text-muted-foreground md:table-cell">
                      {log.clientIp}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell max-w-48 truncate">
                      {log.details || "--"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
