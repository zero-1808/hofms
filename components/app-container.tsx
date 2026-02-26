"use client"

import { useState } from "react"
import { AuthProvider, useAuth } from "@/components/auth-provider"
import { LoginForm } from "@/components/login-form"
import { SetupForm } from "@/components/setup-form"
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
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

function AppShell() {
  const { isAuthenticated, logout } = useAuth()
  const [activeTab, setActiveTab] = useState("files")
  const [setupCompletedAt, setSetupCompletedAt] = useState(0)
  const [showSetup, setShowSetup] = useState(false)

  if (!isAuthenticated) {
    if (showSetup) {
      return (
        <SetupForm
          onSuccess={() => {
            setSetupCompletedAt(Date.now())
            setShowSetup(false)
          }}
        />
      )
    }

    return (
      <LoginForm
        setupKey={setupCompletedAt}
        onRequestSetup={() => setShowSetup(true)}
        onSuccess={() => setActiveTab("files")}
      />
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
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

export function AppContainer() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
