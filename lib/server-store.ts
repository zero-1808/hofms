import fs from "fs"
import path from "path"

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
    serverRunning: true,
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

function getLogs(): LogEntry[] {
  ensureInitialized()
  if (!globalStore.__hofms_logs) globalStore.__hofms_logs = []
  return globalStore.__hofms_logs
}

function getDevices(): Map<string, ConnectedDevice> {
  ensureInitialized()
  if (!globalStore.__hofms_devices) globalStore.__hofms_devices = new Map()
  return globalStore.__hofms_devices
}

function getConfig(): ServerConfig {
  ensureInitialized()
  if (!globalStore.__hofms_config) {
    globalStore.__hofms_config = {
      password: process.env.HOFMS_PASSWORD ?? "",
      port: 3000,
      sharedFolder: path.join(process.cwd(), "hofms-shared"),
      permission: "full-access",
      serverRunning: true,
      blockedIps: [],
      sessionTimeout: 60,
    }
  }
  return globalStore.__hofms_config
}

function getSessions(): Map<string, Session> {
  ensureInitialized()
  if (!globalStore.__hofms_sessions) globalStore.__hofms_sessions = new Map()
  return globalStore.__hofms_sessions
}

function getLoginAttempts(): Map<string, LoginAttempt> {
  ensureInitialized()
  if (!globalStore.__hofms_loginAttempts) globalStore.__hofms_loginAttempts = new Map()
  return globalStore.__hofms_loginAttempts
}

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

export function getAllLogs(): LogEntry[] {
  return getLogs()
}

export function clearLogs(): void {
  globalStore.__hofms_logs = []
  savePersistentState()
}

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

export function getConnectedDevices(): ConnectedDevice[] {
  const devices = getDevices()
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000
  for (const [ip, device] of devices.entries()) {
    if (new Date(device.lastActivity).getTime() < fiveMinutesAgo) devices.delete(ip)
  }
  return Array.from(devices.values())
}

export function removeDevice(ip: string): void {
  getDevices().delete(ip)
}

export function getServerConfig(): ServerConfig {
  return getConfig()
}

export function updateConfig(updates: Partial<ServerConfig>): ServerConfig {
  const config = getConfig()
  const sanitizedUpdates = { ...updates }
  delete sanitizedUpdates.password
  Object.assign(config, sanitizedUpdates)
  savePersistentState()
  return config
}

export function setServerPassword(password: string): void {
  const config = getConfig()
  config.password = password
  savePersistentState()
}

export function isIpBlocked(ip: string): boolean {
  return getConfig().blockedIps.includes(ip)
}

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

export function unblockIp(ip: string): void {
  const config = getConfig()
  config.blockedIps = config.blockedIps.filter((blocked) => blocked !== ip)
  savePersistentState()
}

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

export function validateSession(token: string): Session | null {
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

export function invalidateSession(token: string): void {
  getSessions().delete(token)
}

export function sanitizePath(requestedPath: string): string {
  const config = getConfig()
  if (isAllDrivesMode()) return resolveSafePath(requestedPath) ?? DRIVES_ROOT
  return resolveSafePath(requestedPath) ?? path.resolve(config.sharedFolder)
}

export function isPathAllowed(requestedPath: string): boolean {
  return resolveSafePath(requestedPath) !== null
}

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

export function isAllDrivesMode(): boolean {
  return process.env.HOFMS_ALLOW_ALL_DRIVES === "true" && process.platform === "win32"
}

export function getClientIp(forwardedForHeader: string | null | undefined, realIpHeader?: string | null): string {
  const forwarded = (forwardedForHeader || "").split(",")[0]?.trim()
  const real = (realIpHeader || "").trim()
  return forwarded || real || "127.0.0.1"
}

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

export function clearLoginAttempts(ip: string): void {
  getLoginAttempts().delete(ip)
}
