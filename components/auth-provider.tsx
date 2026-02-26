"use client"

import { createContext, useContext, useState, useCallback, type ReactNode } from "react"

interface AuthContextType {
  token: string | null
  permission: string
  isAuthenticated: boolean
  login: (password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("hofms-token")
    }
    return null
  })
  const [permission, setPermission] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("hofms-permission") || "read-only"
    }
    return "read-only"
  })

  const login = useCallback(async (password: string) => {
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })

      const data = await res.json()

      if (!res.ok) {
        return { success: false, error: data.error || "Login failed" }
      }

      setToken(data.token)
      setPermission(data.permission)
      sessionStorage.setItem("hofms-token", data.token)
      sessionStorage.setItem("hofms-permission", data.permission)

      return { success: true }
    } catch {
      return { success: false, error: "Network error. Is the server running?" }
    }
  }, [])

  const logout = useCallback(() => {
    setToken(null)
    setPermission("read-only")
    sessionStorage.removeItem("hofms-token")
    sessionStorage.removeItem("hofms-permission")
  }, [])

  return (
    <AuthContext.Provider
      value={{
        token,
        permission,
        isAuthenticated: !!token,
        login,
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
