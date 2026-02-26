"use client"

import { useEffect, useState, type FormEvent } from "react"
import { useAuth } from "@/components/auth-provider"
import { Lock, Wifi, Eye, EyeOff, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function LoginForm({
  onSuccess,
  onRequestSetup,
  setupKey = 0,
}: {
  onSuccess: () => void
  onRequestSetup?: () => void
  setupKey?: number
}) {
  const { login } = useAuth()
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [setupRequired, setSetupRequired] = useState(false)
  const [checkingSetup, setCheckingSetup] = useState(true)

  useEffect(() => {
    let mounted = true
    async function checkSetup() {
      try {
        const res = await fetch("/api/setup/status")
        const data = await res.json()
        if (!mounted) return
        setSetupRequired(!!data?.setupRequired)
      } catch {
        if (!mounted) return
        setSetupRequired(false)
      } finally {
        if (mounted) setCheckingSetup(false)
      }
    }
    setCheckingSetup(true)
    checkSetup()
    return () => {
      mounted = false
    }
  }, [setupKey])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    const result = await login(password)
    setLoading(false)

    if (result.success) {
      onSuccess()
    } else {
      setError(result.error || "Login failed")
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
            <Wifi className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground text-balance">
            HOFMS
          </h1>
          <p className="text-sm text-muted-foreground text-pretty">
            Hotspot File Management System
          </p>
        </div>

        <Card className="border-border">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg text-card-foreground">Access Files</CardTitle>
            <CardDescription>
              {setupRequired
                ? "First-time setup is required before clients can log in."
                : "Enter the password provided by the host device to access shared files."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {setupRequired && (
                <div className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground">
                  Server is not configured yet.
                </div>
              )}
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter access password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-10"
                  autoFocus
                  required={!setupRequired}
                  disabled={setupRequired}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                  <span className="sr-only">{showPassword ? "Hide" : "Show"} password</span>
                </button>
              </div>

              {error && (
                <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive-foreground">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={loading || !password || setupRequired || checkingSetup} className="w-full">
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                    Connecting...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Connect <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </Button>

              {setupRequired && onRequestSetup && (
                <Button type="button" variant="outline" onClick={onRequestSetup}>
                  Start First-Time Setup
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
