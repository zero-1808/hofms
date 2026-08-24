"use client"

import { useState } from "react"
import { AuthProvider, useAuth } from "@/components/auth-provider"
import { HostDashboard } from "@/components/host-dashboard"
import { FileManager } from "@/components/file-manager"
import { ActivityLogs } from "@/components/activity-logs"
import { ThemeToggle } from "@/components/theme-toggle"
import {
  Wifi,
  LayoutDashboard,
  FolderOpen,
  ScrollText,
  LogOut,
  CircleHelp,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const WEB_HELP_DISMISSED_KEY = "hofms-help-dismissed-v1"

// A lightweight modal that teaches first-time users the basic app flow.
function OnboardingDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-lg border bg-background p-5 shadow-xl">
        <h2 className="text-lg font-semibold text-foreground">How To Use HOFMS</h2>
        <p className="mt-1 text-sm text-muted-foreground">No login is required. Start in under a minute:</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-foreground">
          <li>Open the app and go to the Files tab.</li>
          <li>If sharing files, go to Dashboard and start the server.</li>
          <li>For Android emulator, use `http://10.0.2.2:3000` as host URL.</li>
          <li>Browse, upload, download, edit, and manage files.</li>
        </ol>
        <div className="mt-5 flex justify-end">
          <Button onClick={onClose}>Got It</Button>
        </div>
      </div>
    </div>
  )
}

// The main authenticated shell that keeps navigation, theming, and logout in one place.
function AppShell() {
  const { logout } = useAuth()
  const [activeTab, setActiveTab] = useState("dashboard")
  const [showHelp, setShowHelp] = useState(() => {
    if (typeof window === "undefined") return false
    return window.localStorage.getItem(WEB_HELP_DISMISSED_KEY) !== "true"
  })

  // The help dialog only needs one action: dismiss it and remember that choice.
  function closeHelp() {
    setShowHelp(false)
    window.localStorage.setItem(WEB_HELP_DISMISSED_KEY, "true")
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <OnboardingDialog open={showHelp} onClose={closeHelp} />
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Wifi className="h-4 w-4 text-primary" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold leading-none text-foreground">HOFMS</span>
              <span className="text-xs text-muted-foreground hidden sm:block">File Manager</span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowHelp(true)}
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
            >
              <CircleHelp className="h-4 w-4" />
              <span className="sr-only">Help</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={logout}
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-6">
          <TabsList className="w-full justify-start bg-muted/50">
            <TabsTrigger value="files" className="gap-2">
              <FolderOpen className="h-4 w-4" />
              <span className="hidden sm:inline">Files</span>
            </TabsTrigger>
            <TabsTrigger value="dashboard" className="gap-2">
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </TabsTrigger>
            <TabsTrigger value="logs" className="gap-2">
              <ScrollText className="h-4 w-4" />
              <span className="hidden sm:inline">Activity</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="files" className="mt-0">
            <FileManager />
          </TabsContent>

          <TabsContent value="dashboard" className="mt-0">
            <HostDashboard />
          </TabsContent>

          <TabsContent value="logs" className="mt-0">
            <ActivityLogs />
          </TabsContent>
        </Tabs>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-4">
        <div className="mx-auto max-w-7xl px-4">
          <p className="text-center text-xs text-muted-foreground">
            HOFMS - Hotspot File Management System - Fully Offline
          </p>
        </div>
      </footer>
    </div>
  )
}

// Wraps the shell in auth state so the rest of the app can assume a valid session.
export function AppContainer() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
