"use client"

import { useState, type FormEvent } from "react"
import { Wifi, Settings, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function SetupForm({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [sharedFolder, setSharedFolder] = useState("")
  const [permission, setPermission] = useState<"read-only" | "full-access">("full-access")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError("")

    if (password !== confirmPassword) {
      setError("Passwords do not match")
      return
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters")
      return
    }

    setLoading(true)
    try {
      const res = await fetch("/api/setup/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          sharedFolder,
          permission,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Setup failed")
      } else {
        onSuccess()
      }
    } catch {
      setError("Network error")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
            <Wifi className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">HOFMS Setup</h1>
          <p className="text-sm text-muted-foreground">Customize your server before first use</p>
        </div>

        <Card className="border-border">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg text-card-foreground">Initial Configuration</CardTitle>
            <CardDescription>
              Set password, shared folder, and default permission.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Input
                type="password"
                placeholder="Set admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Input
                type="password"
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <Input
                placeholder="Shared folder path (optional)"
                value={sharedFolder}
                onChange={(e) => setSharedFolder(e.target.value)}
              />
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-muted-foreground" />
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={permission}
                  onChange={(e) => setPermission(e.target.value as "read-only" | "full-access")}
                >
                  <option value="full-access">Full Access</option>
                  <option value="read-only">Read Only</option>
                </select>
              </div>

              {error && <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive-foreground">{error}</div>}

              <Button type="submit" disabled={loading || !password || !confirmPassword} className="w-full">
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                    Saving...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Complete Setup <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
