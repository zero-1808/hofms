"use client"

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react"

const PUBLIC_TOKEN = "public"

interface AuthContextType {
  token: string | null
  permission: string
  isAuthenticated: boolean
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("hofms-token") || PUBLIC_TOKEN
    }
    return PUBLIC_TOKEN
  })
  const [permission, setPermission] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("hofms-permission") || "full-access"
    }
    return "full-access"
  })

  const logout = useCallback(() => {
    setToken(PUBLIC_TOKEN)
    setPermission("read-only")
    sessionStorage.setItem("hofms-token", PUBLIC_TOKEN)
    sessionStorage.removeItem("hofms-permission")
  }, [])

  useEffect(() => {
    if (!token) return
    let cancelled = false

    const verifySession = async () => {
      try {
        const res = await fetch("/api/server-status", {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok && (res.status === 401 || res.status === 403)) {
          if (!cancelled) logout()
          return
        }
        if (!res.ok) {
          return
        }
        const data = (await res.json()) as { permission?: string }
        const nextPermission = data.permission === "read-only" ? "read-only" : "full-access"
        if (!cancelled) {
          setPermission(nextPermission)
          sessionStorage.setItem("hofms-permission", nextPermission)
        }
      } catch {
        // Keep session as-is on transient network/server errors.
      }
    }

    void verifySession()
    return () => {
      cancelled = true
    }
  }, [token, logout])

  return (
    <AuthContext.Provider
      value={{
        token,
        permission,
        isAuthenticated: !!token,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
