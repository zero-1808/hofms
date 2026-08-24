import { execSync } from "child_process"
import fs from "fs"
import path from "path"
import os from "os"

export interface LogEntry {
  id: string
  timestamp: string
  action: "upload" | "download" | "edit" | "delete" | "create" | "rename" | "login" | "browse"
  fileName: string
  clientIp: string
  details?: string
}

export interface ConnectedDevice {
  ip: string
  connectedAt: string
  lastActivity: string
  userAgent: string
}

export interface ServerConfig {
  password: string
  port: number
  sharedFolder: string
  permission: "read-only" | "full-access"
  serverRunning: boolean
  blockedIps: string[]
  sessionTimeout: number
}

export interface Session {
  token: string
  ip: string
  createdAt: number
  lastActivity: number
}

interface PersistentStore {
  logs: LogEntry[]
  config: ServerConfig
}

type LoginAttempt = {
  count: number
  firstAttemptAt: number
  blockedUntil: number
}

const globalStore = globalThis as unknown as {
  __hofms_initialized?: boolean
  __hofms_logs?: LogEntry[]
  __hofms_devices?: Map<string, ConnectedDevice>
  __hofms_config?: ServerConfig
  __hofms_sessions?: Map<string, Session>
  __hofms_loginAttempts?: Map<string, LoginAttempt>
}

const DATA_DIR = path.join(process.cwd(), ".data")
const STORE_FILE = path.join(DATA_DIR, "hofms-store.json")
const LOGIN_WINDOW_MS = 5 * 60 * 1000
const LOGIN_BLOCK_MS = 15 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 10
export const DRIVES_ROOT = "__ALL_DRIVES__"
export const PUBLIC_TOKEN = "public"

// Reads an integer environment variable and falls back when it is missing or invalid.
function parseIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function ensureInitialized() {
  if (globalStore.__hofms_initialized) return
  globalStore.__hofms_initialized = true

  const envPort = parseIntEnv("HOFMS_PORT", 3000)
  const envSharedFolder = process.env.HOFMS_SHARED_FOLDER
    ? path.resolve(process.env.HOFMS_SHARED_FOLDER)
    : undefined
  const envSessionTimeout = parseIntEnv("HOFMS_SESSION_TIMEOUT_MIN", 60)

  const envPassword = process.env.HOFMS_PASSWORD?.trim() || ""
  const defaultConfig: ServerConfig = {
    password: envPassword,
    port: envPort,
    sharedFolder: envSharedFolder ?? path.join(process.cwd(), "hofms-shared"),
    permission: "full-access",
    serverRunning: false,
    blockedIps: [],
    sessionTimeout: envSessionTimeout,
  }

  let persistent: PersistentStore | null = null
  try {
    if (fs.existsSync(STORE_FILE)) {
      const content = fs.readFileSync(STORE_FILE, "utf-8")
      persistent = JSON.parse(content) as PersistentStore
    }
  } catch {
    persistent = null
  }

  const persistedConfig = persistent?.config as Partial<ServerConfig> | undefined
  const config = {
    ...defaultConfig,
    ...(persistedConfig || {}),
    password: envPassword || persistedConfig?.password || defaultConfig.password,
    port: envPort,
    sharedFolder: envSharedFolder ?? (persistedConfig?.sharedFolder || defaultConfig.sharedFolder),
    sessionTimeout: envSessionTimeout,
  }

  globalStore.__hofms_logs = persistent?.logs || []
  globalStore.__hofms_devices = new Map()
  globalStore.__hofms_sessions = new Map()
  globalStore.__hofms_loginAttempts = new Map()
  globalStore.__hofms_config = config
}

// Persists the current config and a bounded log history to disk.
function savePersistentState() {
  ensureInitialized()
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    const config = getConfig()
    const payload: PersistentStore = {
      logs: getLogs().slice(0, 1000),
      config: {
        password: config.password,
        port: config.port,
        sharedFolder: config.sharedFolder,
        permission: config.permission,
        serverRunning: config.serverRunning,
        blockedIps: config.blockedIps,
        sessionTimeout: config.sessionTimeout,
      },
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(payload, null, 2), "utf-8")
  } catch {
    // Non-fatal for runtime flow; persistence is best-effort.
  }
}

// Returns the shared activity log list, initializing it on first access.
function getLogs(): LogEntry[] {
  ensureInitialized()
  if (!globalStore.__hofms_logs) globalStore.__hofms_logs = []
  return globalStore.__hofms_logs
}

// Returns the current in-memory map of connected devices keyed by IP.
function getDevices(): Map<string, ConnectedDevice> {
  ensureInitialized()
  if (!globalStore.__hofms_devices) globalStore.__hofms_devices = new Map()
  return globalStore.__hofms_devices
}

// Returns the active server configuration snapshot.
function getConfig(): ServerConfig {
  ensureInitialized()
  if (!globalStore.__hofms_config) {
    globalStore.__hofms_config = {
      password: process.env.HOFMS_PASSWORD ?? "",
      port: 3000,
      sharedFolder: path.join(process.cwd(), "hofms-shared"),
      permission: "full-access",
      serverRunning: false,
      blockedIps: [],
      sessionTimeout: 60,
    }
  }
  return globalStore.__hofms_config
}

// Returns the active session map used to authorize API requests.
function getSessions(): Map<string, Session> {
  ensureInitialized()
  if (!globalStore.__hofms_sessions) globalStore.__hofms_sessions = new Map()
  return globalStore.__hofms_sessions
}

// Returns the rolling login-attempt tracker used for rate limiting.
function getLoginAttempts(): Map<string, LoginAttempt> {
  ensureInitialized()
  if (!globalStore.__hofms_loginAttempts) globalStore.__hofms_loginAttempts = new Map()
  return globalStore.__hofms_loginAttempts
}

// Adds a new activity entry and keeps the log bounded so persistence stays small.
export function addLog(entry: Omit<LogEntry, "id" | "timestamp">): LogEntry {
  const logs = getLogs()
  const newEntry: LogEntry = {
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  }
  logs.unshift(newEntry)
  if (logs.length > 1000) logs.pop()
  savePersistentState()
  return newEntry
}

// Returns the current activity history in most-recent-first order.
export function getAllLogs(): LogEntry[] {
  return getLogs()
}

// Clears the stored activity history and saves the empty state.
export function clearLogs(): void {
  globalStore.__hofms_logs = []
  savePersistentState()
}

// Records or refreshes a device entry so the dashboard can show active clients.
export function trackDevice(ip: string, userAgent: string): void {
  const devices = getDevices()
  const existing = devices.get(ip)
  if (existing) {
    existing.lastActivity = new Date().toISOString()
    existing.userAgent = userAgent
  } else {
    devices.set(ip, {
      ip,
      connectedAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      userAgent,
    })
  }
}

// Drops stale devices so the dashboard only shows recent activity.
export function getConnectedDevices(): ConnectedDevice[] {
  const devices = getDevices()
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000
  for (const [ip, device] of devices.entries()) {
    if (new Date(device.lastActivity).getTime() < fiveMinutesAgo) devices.delete(ip)
  }
  return Array.from(devices.values())
}

// Removes a client from the connected-device list.
export function removeDevice(ip: string): void {
  getDevices().delete(ip)
}

// Exposes the live server config to API routes and UI queries.
export function getServerConfig(): ServerConfig {
  return getConfig()
}

// Applies a partial config update while keeping password changes controlled elsewhere.
export function updateConfig(updates: Partial<ServerConfig>): ServerConfig {
  const config = getConfig()
  const sanitizedUpdates = { ...updates }
  delete sanitizedUpdates.password
  Object.assign(config, sanitizedUpdates)
  savePersistentState()
  return config
}

// Toggles the running flag and clears connected clients when the host stops.
export function setServerRunning(serverRunning: boolean): ServerConfig {
  const config = getConfig()
  config.serverRunning = serverRunning
  if (!serverRunning) {
    getDevices().clear()
  }
  savePersistentState()
  return config
}

// Replaces the configured host password and persists the change.
export function setServerPassword(password: string): void {
  const config = getConfig()
  config.password = password
  savePersistentState()
}

// Checks whether a client IP is currently blocked from accessing the server.
export function isIpBlocked(ip: string): boolean {
  return getConfig().blockedIps.includes(ip)
}

// Adds an IP to the blocked list, removes its device record, and invalidates sessions.
export function blockIp(ip: string): void {
  const config = getConfig()
  if (!config.blockedIps.includes(ip)) config.blockedIps.push(ip)
  removeDevice(ip)
  const sessions = getSessions()
  for (const [token, session] of sessions.entries()) {
    if (session.ip === ip) sessions.delete(token)
  }
  savePersistentState()
}

// Removes an IP from the blocked list.
export function unblockIp(ip: string): void {
  const config = getConfig()
  config.blockedIps = config.blockedIps.filter((blocked) => blocked !== ip)
  savePersistentState()
}

// Creates a new session token for a client IP.
export function createSession(ip: string): string {
  const sessions = getSessions()
  const token = crypto.randomUUID()
  sessions.set(token, {
    token,
    ip,
    createdAt: Date.now(),
    lastActivity: Date.now(),
  })
  return token
}

// Validates a session token and refreshes its activity timestamp when it is still valid.
export function validateSession(token: string): Session | null {
  if (token === PUBLIC_TOKEN) {
    return {
      token: PUBLIC_TOKEN,
      ip: "public",
      createdAt: Date.now(),
      lastActivity: Date.now(),
    }
  }

  const sessions = getSessions()
  const session = sessions.get(token)
  if (!session) return null

  const config = getConfig()
  const timeoutMs = config.sessionTimeout * 60 * 1000
  if (Date.now() - session.lastActivity > timeoutMs) {
    sessions.delete(token)
    return null
  }

  session.lastActivity = Date.now()
  return session
}

// Chooses the most useful LAN IP so the host can show a reachable URL to clients.
export function getPreferredHostIp(): string {
  const isUsableIp = (ip: string): boolean => {
    if (!ip) return false
    if (ip.startsWith("127.")) return false
    if (ip.startsWith("169.254.")) return false
    if (ip.startsWith("192.168.56.")) return false
    return true
  }

  const scoreInterface = (name: string): number => {
    const normalized = name.toLowerCase()
    if (normalized.includes("wi-fi") || normalized.includes("wifi") || normalized.includes("wireless") || normalized.includes("wlan")) return 100
    if (normalized.includes("ethernet")) return 60
    if (normalized.includes("vbox") || normalized.includes("virtualbox")) return -100
    if (normalized.includes("vmware") || normalized.includes("hyper-v") || normalized.includes("vethernet")) return -90
    if (normalized.includes("loopback") || normalized.includes("docker") || normalized.includes("wsl") || normalized.includes("tunnel") || normalized.includes("tap")) return -80
    return 0
  }

  const isPreferredSubnet = (ip: string): boolean =>
    ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("172.")

  // Windows-first strategy: choose the adapter that is UP and has a default gateway.
  if (process.platform === "win32") {
    try {
      const ps = `
$items = Get-NetIPConfiguration |
  Where-Object { $_.IPv4Address -ne $null -and $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq 'Up' } |
  Select-Object InterfaceAlias, @{Name='IP';Expression={$_.IPv4Address.IPAddress}}, @{Name='GW';Expression={$_.IPv4DefaultGateway.NextHop}}
$items | ConvertTo-Json -Compress
      `.trim()

      const raw = execSync(`powershell -NoProfile -ExecutionPolicy Bypass -Command "${ps.replace(/"/g, '\\"')}"`, {
        stdio: ["ignore", "pipe", "ignore"],
        encoding: "utf-8",
      }).trim()

      if (raw) {
        const parsed = JSON.parse(raw) as
          | { InterfaceAlias: string; IP: string; GW: string }
          | Array<{ InterfaceAlias?: string; IP?: string; GW?: string }>

        const rows = (Array.isArray(parsed) ? parsed : [parsed])
          .filter((row) => isUsableIp((row.IP || "").trim()))
          .sort((a, b) => scoreInterface(b.InterfaceAlias || "") - scoreInterface(a.InterfaceAlias || ""))

        for (const row of rows) {
          const ip = (row.IP || "").trim()
          if (isUsableIp(ip)) return ip
        }
      }
    } catch {
      // Fall back below.
    }
  }

  try {
    const nets = os.networkInterfaces()

    const interfaces = Object.entries(nets)
      .map(([ifaceName, iface]) => ({ ifaceName, iface }))
      .sort((a, b) => scoreInterface(b.ifaceName) - scoreInterface(a.ifaceName))

    for (const { ifaceName, iface } of interfaces) {
      if (scoreInterface(ifaceName) < 0) continue
      for (const addr of iface || []) {
        const isIPv4 = addr.family === "IPv4" || (addr.family as any) === 4
        if (!isIPv4 || addr.internal) continue
        if (!isUsableIp(addr.address)) continue
        if (isPreferredSubnet(addr.address)) return addr.address
      }
    }

    for (const { ifaceName, iface } of interfaces) {
      if (scoreInterface(ifaceName) < 0) continue
      for (const addr of iface || []) {
        const isIPv4 = addr.family === "IPv4" || (addr.family as any) === 4
        if (isIPv4 && !addr.internal && isUsableIp(addr.address)) return addr.address
      }
    }

    for (const iface of Object.values(nets)) {
      for (const addr of iface || []) {
        const isIPv4 = addr.family === "IPv4" || (addr.family as any) === 4
        if (isIPv4 && !addr.internal && isUsableIp(addr.address)) return addr.address
      }
    }
  } catch {
    // If all else fails, return loopback.
  }

  return "127.0.0.1"
}

// Removes a session token immediately.
export function invalidateSession(token: string): void {
  getSessions().delete(token)
}

// Normalizes a requested path to a safe access target inside the shared folder.
export function sanitizePath(requestedPath: string): string {
  const config = getConfig()
  if (isAllDrivesMode()) return resolveSafePath(requestedPath) ?? DRIVES_ROOT
  return resolveSafePath(requestedPath) ?? path.resolve(config.sharedFolder)
}

export function isPathAllowed(requestedPath: string): boolean {
  return resolveSafePath(requestedPath) !== null
}

// Resolves a path while preventing traversal outside the shared folder.
export function resolveSafePath(requestedPath: string): string | null {
  if (!requestedPath) return null
  if (isAllDrivesMode()) {
    if (requestedPath === DRIVES_ROOT) return DRIVES_ROOT
    const normalizedInput = requestedPath.replace(/\\/g, "/")
    if (!path.isAbsolute(normalizedInput)) return null
    return path.resolve(normalizedInput)
  }

  const config = getConfig()
  const base = path.resolve(config.sharedFolder)
  const normalizedInput = requestedPath.replace(/\\/g, "/")
  const candidate = path.isAbsolute(normalizedInput) ? normalizedInput : path.join(base, normalizedInput)
  const resolved = path.resolve(candidate)
  const rel = path.relative(base, resolved)
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) return resolved
  return null
}

// Enables the Windows-only "all drives" browsing mode when explicitly requested.
export function isAllDrivesMode(): boolean {
  return process.env.HOFMS_ALLOW_ALL_DRIVES === "true" && process.platform === "win32"
}

// Extracts the best-effort client IP from forwarded headers.
export function getClientIp(forwardedForHeader: string | null | undefined, realIpHeader?: string | null): string {
  const forwarded = (forwardedForHeader || "").split(",")[0]?.trim()
  const real = (realIpHeader || "").trim()
  return forwarded || real || "127.0.0.1"
}

// Returns the current login block status for a client IP.
export function getLoginRateLimit(ip: string): { blocked: boolean; retryAfterSeconds: number } {
  const attempts = getLoginAttempts()
  const current = attempts.get(ip)
  if (!current) return { blocked: false, retryAfterSeconds: 0 }

  if (current.blockedUntil > Date.now()) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((current.blockedUntil - Date.now()) / 1000)),
    }
  }

  if (Date.now() - current.firstAttemptAt > LOGIN_WINDOW_MS) {
    attempts.delete(ip)
  }
  return { blocked: false, retryAfterSeconds: 0 }
}

// Records a failed login attempt and starts a block when the threshold is hit.
export function registerFailedLogin(ip: string): void {
  const attempts = getLoginAttempts()
  const now = Date.now()
  const current = attempts.get(ip)

  if (!current || now - current.firstAttemptAt > LOGIN_WINDOW_MS) {
    attempts.set(ip, { count: 1, firstAttemptAt: now, blockedUntil: 0 })
    return
  }

  current.count += 1
  if (current.count >= LOGIN_MAX_ATTEMPTS) {
    current.blockedUntil = now + LOGIN_BLOCK_MS
  }
}

// Clears any rate-limit history for a client after a successful login.
export function clearLoginAttempts(ip: string): void {
  getLoginAttempts().delete(ip)
}
