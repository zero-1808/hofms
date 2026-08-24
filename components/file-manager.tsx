
"use client"

import { useState, useCallback, useRef } from "react"
import { useAuth } from "@/components/auth-provider"
import useSWR from "swr"
import {
  Folder,
  File,
  FileText,
  Image as ImageIcon,
  FileCode,
  FileSpreadsheet,
  Archive,
  Music,
  Video,
  Upload,
  FolderPlus,
  FilePlus,
  Search,
  ChevronRight,
  Home,
  MoreHorizontal,
  Download,
  Pencil,
  Trash2,
  Eye,
  ArrowUpDown,
  X,
  ArrowRightLeft,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { toast } from "sonner"

interface FileItem {
  name: string
  type: string
  size: number
  modified: string
  path: string
  isDirectory: boolean
}

interface FilesResponse {
  files: FileItem[]
  currentPath: string
  parentPath: string | null
  rootPath: string
}

type ConflictStrategy = "error" | "overwrite" | "keep-both"
type MoveCopyOperation = "move" | "copy"
type PreviewKind = "text" | "image" | "video" | "audio" | "pdf" | "other"

// Chooses a file icon that matches the detected content type.
function getFileIcon(type: string, isDirectory: boolean) {
  if (isDirectory) return <Folder className="h-5 w-5 text-primary" />
  switch (type) {
    case "text":
      return <FileText className="h-5 w-5 text-blue-500" />
    case "image":
      return <ImageIcon className="h-5 w-5 text-emerald-500" />
    case "pdf":
      return <FileText className="h-5 w-5 text-red-500" />
    case "archive":
      return <Archive className="h-5 w-5 text-amber-500" />
    case "audio":
      return <Music className="h-5 w-5 text-pink-500" />
    case "video":
      return <Video className="h-5 w-5 text-indigo-500" />
    case "document":
      return <FileText className="h-5 w-5 text-blue-500" />
    case "spreadsheet":
      return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
    default:
      return <File className="h-5 w-5 text-muted-foreground" />
  }
}

// Formats byte counts into a human-readable size label.
function formatFileSize(bytes: number): string {
  if (bytes === 0) return "--"
  const units = ["B", "KB", "MB", "GB"]
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

// Identifies plain-text files so the editor and preview logic can treat them safely.
function isTextFile(name: string): boolean {
  const textExts = [".txt", ".md", ".csv", ".json", ".html", ".css", ".js", ".ts", ".xml", ".yaml", ".yml", ".log", ".env", ".sh", ".py"]
  return textExts.some((ext) => name.toLowerCase().endsWith(ext))
}

// Full file-management workspace for browsing, editing, uploading, renaming, and deleting files.
export function FileManager() {
  const { token, permission } = useAuth()
  const [currentPath, setCurrentPath] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [sortField, setSortField] = useState<"name" | "size" | "modified">("name")
  const [sortAsc, setSortAsc] = useState(true)
  const [conflictStrategy, setConflictStrategy] = useState<ConflictStrategy>("error")
  const [selectedPaths, setSelectedPaths] = useState<string[]>([])

  const [createFolderOpen, setCreateFolderOpen] = useState(false)
  const [createFileOpen, setCreateFileOpen] = useState(false)
  const [editFileOpen, setEditFileOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [moveCopyOpen, setMoveCopyOpen] = useState(false)

  const [newFolderName, setNewFolderName] = useState("")
  const [newFileName, setNewFileName] = useState("")
  const [newFileContent, setNewFileContent] = useState("")
  const [editContent, setEditContent] = useState("")
  const [editFileName, setEditFileName] = useState("")
  const [editFilePath, setEditFilePath] = useState("")
  const [previewContent, setPreviewContent] = useState("")
  const [previewFileName, setPreviewFileName] = useState("")
  const [previewKind, setPreviewKind] = useState<PreviewKind>("other")
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string>("")
  const [renamePath, setRenamePath] = useState("")
  const [renameValue, setRenameValue] = useState("")
  const [deletePath, setDeletePath] = useState("")
  const [deleteName, setDeleteName] = useState("")
  const [uploading, setUploading] = useState(false)
  const [moveCopyDestination, setMoveCopyDestination] = useState("")
  const [moveCopyOperation, setMoveCopyOperation] = useState<MoveCopyOperation>("move")

  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  const fetcher = useCallback(async (url: string) => {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json?.error || "Failed to fetch files")
    }
    return json
  }, [token])

  const apiPath = currentPath ? `/api/files?path=${encodeURIComponent(currentPath)}` : "/api/files"
  const { data, mutate, isLoading, error } = useSWR<FilesResponse>(token ? apiPath : null, fetcher, {
    onErrorRetry: (err, _key, _config, revalidate, opts) => {
      if (err?.message?.includes("Server is stopped")) return
      if (opts.retryCount >= 3) return
      setTimeout(() => revalidate({ retryCount: opts.retryCount }), 3000)
    },
  })

  const isServerStopped = error?.message?.includes("Server is stopped") || error?.message?.includes("503")
  const isWriteAllowed = permission === "full-access"
  const files = data?.files || []
  const filtered = files.filter((f) => {
    const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesType = typeFilter === "all" || (typeFilter === "directory" ? f.isDirectory : f.type === typeFilter)
    return matchesSearch && matchesType
  })

  const sorted = [...filtered].sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1
    if (!a.isDirectory && b.isDirectory) return 1
    let cmp = 0
    if (sortField === "name") cmp = a.name.localeCompare(b.name)
    else if (sortField === "size") cmp = a.size - b.size
    else cmp = new Date(a.modified).getTime() - new Date(b.modified).getTime()
    return sortAsc ? cmp : -cmp
  })

  const allVisibleSelected = sorted.length > 0 && sorted.every((f) => selectedPaths.includes(f.path))

  // Keeps the active sort column and direction in sync with the table headers.
  function toggleSort(field: "name" | "size" | "modified") {
    if (sortField === field) setSortAsc(!sortAsc)
    else {
      setSortField(field)
      setSortAsc(true)
    }
  }

  // Moves into a directory and resets search and selection state.
  function navigateTo(nextPath: string) {
    setCurrentPath(nextPath)
    setSearchQuery("")
    setMoveCopyDestination(nextPath)
    setSelectedPaths([])
  }

  // Goes up one directory level when a parent path exists.
  function navigateUp() {
    if (data?.parentPath) navigateTo(data.parentPath)
  }

  // Jumps back to the current root folder for the browsing session.
  function navigateToRoot() {
    if (data?.rootPath) navigateTo(data.rootPath)
  }

  // Toggles a single file or folder selection.
  function toggleSelect(filePath: string) {
    setSelectedPaths((prev) => (prev.includes(filePath) ? prev.filter((p) => p !== filePath) : [...prev, filePath]))
  }

  // Selects or clears every item currently visible in the table.
  function toggleSelectAllVisible() {
    if (allVisibleSelected) setSelectedPaths((prev) => prev.filter((p) => !sorted.some((f) => f.path === p)))
    else setSelectedPaths((prev) => [...new Set([...prev, ...sorted.map((f) => f.path)])])
  }

  // Builds the breadcrumb trail that mirrors the current folder path.
  function getBreadcrumbs(): { name: string; path: string }[] {
    if (!data || typeof data.rootPath !== "string" || typeof data.currentPath !== "string") return []
    const root = data.rootPath
    const current = data.currentPath
    if (root === "__ALL_DRIVES__") {
      if (current === "__ALL_DRIVES__") return [{ name: "Drives", path: root }]
      const normalized = current.replace(/\\/g, "/")
      const parts = normalized.split("/").filter(Boolean)
      if (parts.length === 0) return [{ name: "Drives", path: root }]
      const crumbs = [{ name: "Drives", path: root }]
      let accumulated = `${parts[0]}\\`
      crumbs.push({ name: parts[0], path: accumulated })
      for (let i = 1; i < parts.length; i += 1) {
        accumulated = `${accumulated}${parts[i]}\\`
        crumbs.push({ name: parts[i], path: accumulated })
      }
      return crumbs
    }
    if (!current.startsWith(root)) return []
    const relative = current.slice(root.length)
    const parts = relative.split(/[\\/]+/).filter(Boolean)
    const crumbs = [{ name: "Root", path: root }]
    let accumulated = root
    for (const part of parts) {
      accumulated = `${accumulated}${accumulated.endsWith("\\") || accumulated.endsWith("/") ? "" : pathSeparator(accumulated)}${part}`
      crumbs.push({ name: part, path: accumulated })
    }
    return crumbs
  }

  // Chooses the path separator that matches the current target path.
  function pathSeparator(targetPath: string): string {
    return targetPath.includes("\\") ? "\\" : "/"
  }

  // Uploads one file or an entire folder tree while respecting conflict strategy.
  async function handleUpload(fileList: FileList, folderMode = false) {
    if (!isWriteAllowed) {
      toast.error("Write access denied. Server is in read-only mode.")
      return
    }
    setUploading(true)
    const uploadPath = currentPath || data?.rootPath || ""
    let successCount = 0
    for (const file of Array.from(fileList)) {
      const relativePath = folderMode ? (file as File & { webkitRelativePath?: string }).webkitRelativePath : ""
      const formData = new FormData()
      formData.append("file", file)
      formData.append("path", uploadPath)
      formData.append("conflictStrategy", conflictStrategy)
      if (relativePath) formData.append("relativePath", relativePath)
      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        })
        if (res.ok) successCount += 1
        else {
          const d = await res.json().catch(() => ({}))
          toast.error(d.error || `Failed to upload ${file.name}`)
        }
      } catch {
        toast.error(`Failed to upload ${file.name}`)
      }
    }
    setUploading(false)
    if (successCount > 0) {
      toast.success(`Uploaded ${successCount} item${successCount > 1 ? "s" : ""}`)
      await mutate()
    }
  }

  // Creates a new folder in the current directory.
  async function handleCreateFolder() {
    if (!newFolderName.trim()) return
    try {
      const res = await fetch("/api/create-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ folderName: newFolderName.trim(), targetPath: currentPath || data?.rootPath, conflictStrategy }),
      })
      if (res.ok) {
        toast.success(`Folder \"${newFolderName}\" created`)
        setNewFolderName("")
        setCreateFolderOpen(false)
        await mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Failed to create folder")
      }
    } catch {
      toast.error("Failed to create folder")
    }
  }

  // Creates a new text file with optional starter content.
  async function handleCreateFile() {
    if (!newFileName.trim()) return
    try {
      const res = await fetch("/api/create-file", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ fileName: newFileName.trim(), content: newFileContent, targetPath: currentPath || data?.rootPath, conflictStrategy }),
      })
      if (res.ok) {
        toast.success(`File \"${newFileName}\" created`)
        setNewFileName("")
        setNewFileContent("")
        setCreateFileOpen(false)
        await mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Failed to create file")
      }
    } catch {
      toast.error("Failed to create file")
    }
  }

  // Fetches a file for editing and opens the editor dialog.
  async function openEditFile(filePath: string, name: string) {
    try {
      const res = await fetch(`/api/edit-file?path=${encodeURIComponent(filePath)}`, { headers: { Authorization: `Bearer ${token}` } })
      const d = await res.json()
      if (res.ok) {
        setEditContent(d.content)
        setEditFileName(name)
        setEditFilePath(filePath)
        setEditFileOpen(true)
      } else {
        toast.error(d.error || "Failed to read file")
      }
    } catch {
      toast.error("Failed to read file")
    }
  }

  // Saves the current editor contents back to the server.
  async function handleSaveEdit() {
    try {
      const res = await fetch("/api/edit-file", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ filePath: editFilePath, content: editContent }),
      })
      if (res.ok) {
        toast.success("File saved")
        setEditFileOpen(false)
        await mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Failed to save")
      }
    } catch {
      toast.error("Failed to save")
    }
  }

  async function openPreview(filePath: string, name: string) {
    try {
      const res = await fetch(`/api/download?path=${encodeURIComponent(filePath)}&disposition=inline`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast.error(d.error || "Failed to open file")
        return
      }

      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl)
        setPreviewBlobUrl("")
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase()
      const blob = await res.blob()
      const blobUrl = URL.createObjectURL(blob)

      let kind: PreviewKind = "other"
      if (contentType.startsWith("image/")) kind = "image"
      else if (contentType.startsWith("video/")) kind = "video"
      else if (contentType.startsWith("audio/")) kind = "audio"
      else if (contentType.includes("pdf")) kind = "pdf"
      else if (contentType.startsWith("text/") || contentType.includes("json") || contentType.includes("xml")) kind = "text"
      else if (isTextFile(name)) kind = "text"

      setPreviewKind(kind)
      setPreviewFileName(name)

      if (kind === "text") {
        const text = await blob.text()
        setPreviewContent(text)
      } else {
        setPreviewContent("")
      }

      setPreviewBlobUrl(blobUrl)
      setPreviewOpen(true)
    } catch {
      toast.error("Failed to preview file")
    }
  }

  // Closes the preview and releases any object URL that was created for it.
  function closePreview(open: boolean) {
    setPreviewOpen(open)
    if (!open && previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl)
      setPreviewBlobUrl("")
      setPreviewContent("")
      setPreviewKind("other")
    }
  }

  // Downloads a file directly to the user's device.
  async function handleDownload(filePath: string) {
    try {
      const res = await fetch(`/api/download?path=${encodeURIComponent(filePath)}`, { headers: { Authorization: `Bearer ${token}` } })
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filePath.split("/").pop() || "file"
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("Download failed")
    }
  }

  // Renames the selected file or folder using the server-side conflict strategy.
  async function handleRename() {
    if (!renameValue.trim()) return
    try {
      const res = await fetch("/api/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ oldPath: renamePath, newName: renameValue.trim(), conflictStrategy }),
      })
      if (res.ok) {
        toast.success("Renamed successfully")
        setRenameOpen(false)
        await mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Rename failed")
      }
    } catch {
      toast.error("Rename failed")
    }
  }

  // Deletes the currently selected file or folder.
  async function handleDelete() {
    try {
      const res = await fetch("/api/delete-file", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ filePath: deletePath }),
      })
      if (res.ok) {
        toast.success(`Deleted \"${deleteName}\"`)
        setDeleteOpen(false)
        await mutate()
      } else {
        const d = await res.json()
        toast.error(d.error || "Delete failed")
      }
    } catch {
      toast.error("Delete failed")
    }
  }

  // Deletes every selected item and then refreshes the listing.
  async function handleBulkDelete() {
    if (selectedPaths.length === 0) return
    let success = 0
    for (const p of selectedPaths) {
      try {
        const res = await fetch("/api/delete-file", {
          method: "DELETE",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ filePath: p }),
        })
        if (res.ok) success += 1
      } catch {
      }
    }
    const total = selectedPaths.length
    setSelectedPaths([])
    await mutate()
    toast.success(`Deleted ${success}/${total} selected item(s)`)
  }

  // Moves or copies the selected items to another folder in one server round-trip.
  async function handleBulkMoveCopy() {
    if (selectedPaths.length === 0 || !moveCopyDestination.trim()) return
    try {
      const total = selectedPaths.length
      const res = await fetch("/api/move-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          paths: selectedPaths,
          destinationPath: moveCopyDestination,
          operation: moveCopyOperation,
          conflictStrategy,
        }),
      })
      const d = await res.json()
      if (!res.ok) {
        toast.error(d.error || "Operation failed")
        return
      }
      setMoveCopyOpen(false)
      setSelectedPaths([])
      await mutate()
      toast.success(`${moveCopyOperation === "move" ? "Moved" : "Copied"} ${d.successCount}/${total} item(s)`)
    } catch {
      toast.error("Operation failed")
    }
  }

  const breadcrumbs = getBreadcrumbs()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 max-w-xl gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search files..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
            {searchQuery && (
              <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
                <span className="sr-only">Clear search</span>
              </button>
            )}
          </div>
          <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All types</option>
            <option value="directory">Folders</option>
            <option value="text">Text</option>
            <option value="image">Images</option>
            <option value="pdf">PDF</option>
            <option value="archive">Archive</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="document">Documents</option>
            <option value="spreadsheet">Spreadsheets</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={conflictStrategy} onChange={(e) => setConflictStrategy(e.target.value as ConflictStrategy)}>
            <option value="error">Conflict: Error</option>
            <option value="overwrite">Conflict: Overwrite</option>
            <option value="keep-both">Conflict: Keep Both</option>
          </select>

          {isWriteAllowed ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) handleUpload(e.target.files, false)
                  e.target.value = ""
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                className="hidden"
                {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                onChange={(e) => {
                  if (e.target.files) handleUpload(e.target.files, true)
                  e.target.value = ""
                }}
              />
              <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                <Upload className="mr-2 h-4 w-4" />
                {uploading ? "Uploading..." : "Upload Files"}
              </Button>
              <Button variant="outline" size="sm" onClick={() => folderInputRef.current?.click()} disabled={uploading}>
                <Upload className="mr-2 h-4 w-4" />
                Upload Folder
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCreateFolderOpen(true)}>
                <FolderPlus className="mr-2 h-4 w-4" />
                New Folder
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCreateFileOpen(true)}>
                <FilePlus className="mr-2 h-4 w-4" />
                New File
              </Button>
            </>
          ) : (
            <Badge variant="secondary" className="text-xs">Read Only Mode</Badge>
          )}
        </div>
      </div>

      {isWriteAllowed && selectedPaths.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-2">
          <span className="text-sm text-muted-foreground">{selectedPaths.length} selected</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMoveCopyDestination(currentPath || data?.currentPath || data?.rootPath || "")
              setMoveCopyOpen(true)
            }}
          >
            <ArrowRightLeft className="mr-2 h-4 w-4" />
            Move / Copy
          </Button>
          <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
            <Trash2 className="mr-2 h-4 w-4" />
            Delete Selected
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelectedPaths([])}>Clear Selection</Button>
        </div>
      )}

      {isServerStopped && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-600 dark:text-amber-400">
          Server is not running. Go to the Dashboard tab and start the server.
        </div>
      )}
      {error && !isServerStopped && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-foreground">
          {(error as Error).message || "Failed to load files"}
        </div>
      )}
      <nav className="flex items-center gap-1 overflow-x-auto text-sm" aria-label="Breadcrumb">
        <button onClick={navigateToRoot} className="flex shrink-0 items-center gap-1 text-muted-foreground hover:text-foreground">
          <Home className="h-4 w-4" />
        </button>
        {breadcrumbs.slice(1).map((crumb, i) => (
          <div key={crumb.path} className="flex shrink-0 items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
            <button
              onClick={() => navigateTo(crumb.path)}
              className={`hover:text-foreground ${i === breadcrumbs.length - 2 ? "font-medium text-foreground" : "text-muted-foreground"}`}
            >
              {crumb.name}
            </button>
          </div>
        ))}
      </nav>

      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAllVisible} aria-label="Select all visible files" />
              </TableHead>
              <TableHead className="w-10" />
              <TableHead>
                <button onClick={() => toggleSort("name")} className="flex items-center gap-1 hover:text-foreground">
                  Name
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="hidden sm:table-cell">Type</TableHead>
              <TableHead className="hidden md:table-cell">
                <button onClick={() => toggleSort("size")} className="flex items-center gap-1 hover:text-foreground">
                  Size
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="hidden lg:table-cell">
                <button onClick={() => toggleSort("modified")} className="flex items-center gap-1 hover:text-foreground">
                  Modified
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="w-12">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.parentPath && (
              <TableRow className="cursor-pointer hover:bg-accent/50" onClick={navigateUp}>
                <TableCell />
                <TableCell>
                  <Folder className="h-5 w-5 text-muted-foreground" />
                </TableCell>
                <TableCell colSpan={5} className="text-muted-foreground">..</TableCell>
              </TableRow>
            )}
            {isLoading && !isServerStopped ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                    Loading files...
                  </div>
                </TableCell>
              </TableRow>
            ) : sorted.length === 0 && !isServerStopped ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                  {searchQuery || typeFilter !== "all" ? "No files match your filter" : "This folder is empty"}
                </TableCell>
              </TableRow>
            ) : (
              sorted.map((file) => (
                <TableRow key={file.path} className={file.isDirectory ? "cursor-pointer" : ""} onClick={() => { if (file.isDirectory) navigateTo(file.path) }}>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={selectedPaths.includes(file.path)} onChange={() => toggleSelect(file.path)} aria-label={`Select ${file.name}`} />
                  </TableCell>
                  <TableCell>{getFileIcon(file.type, file.isDirectory)}</TableCell>
                  <TableCell className="font-medium text-card-foreground">{file.name}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{file.isDirectory ? "Folder" : file.type}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{formatFileSize(file.size)}</TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{new Date(file.modified).toLocaleDateString()}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                          <span className="sr-only">Actions for {file.name}</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!file.isDirectory && (
                          <DropdownMenuItem onClick={() => handleDownload(file.path)}>
                            <Download className="mr-2 h-4 w-4" />
                            Download
                          </DropdownMenuItem>
                        )}
                        {!file.isDirectory && (
                          <DropdownMenuItem onClick={() => openPreview(file.path, file.name)}>
                            <Eye className="mr-2 h-4 w-4" />
                            Open / Preview
                          </DropdownMenuItem>
                        )}
                        {!file.isDirectory && isTextFile(file.name) && isWriteAllowed && (
                          <DropdownMenuItem onClick={() => openEditFile(file.path, file.name)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                        )}
                        {isWriteAllowed && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => { setRenamePath(file.path); setRenameValue(file.name); setRenameOpen(true) }}>
                              <FileCode className="mr-2 h-4 w-4" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive-foreground" onClick={() => { setDeletePath(file.path); setDeleteName(file.name); setDeleteOpen(true) }}>
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <Dialog open={createFolderOpen} onOpenChange={setCreateFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Folder</DialogTitle>
            <DialogDescription>Enter a name for the new folder</DialogDescription>
          </DialogHeader>
          <Input placeholder="Folder name" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()} autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateFolderOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateFolder} disabled={!newFolderName.trim()}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createFileOpen} onOpenChange={setCreateFileOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create New File</DialogTitle>
            <DialogDescription>Enter a filename and optional content</DialogDescription>
          </DialogHeader>
          <Input placeholder="Filename (e.g., notes.txt)" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} autoFocus />
          <Textarea placeholder="File content (optional)" value={newFileContent} onChange={(e) => setNewFileContent(e.target.value)} rows={6} className="font-mono text-sm" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateFileOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateFile} disabled={!newFileName.trim()}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editFileOpen} onOpenChange={setEditFileOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Edit: {editFileName}</DialogTitle>
            <DialogDescription>Modify the file content and save</DialogDescription>
          </DialogHeader>
          <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={16} className="font-mono text-sm" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditFileOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveEdit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={previewOpen} onOpenChange={closePreview}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>{previewFileName}</DialogTitle>
            <DialogDescription>Open file before download</DialogDescription>
          </DialogHeader>
          {previewKind === "text" && (
            <pre className="overflow-auto rounded-lg bg-muted p-4 text-sm text-card-foreground font-mono max-h-96">{previewContent}</pre>
          )}
          {previewKind === "image" && previewBlobUrl && (
            <div className="max-h-96 overflow-auto rounded-lg bg-muted p-2">
              <img src={previewBlobUrl} alt={previewFileName} className="mx-auto max-h-96 w-auto" />
            </div>
          )}
          {previewKind === "video" && previewBlobUrl && (
            <video src={previewBlobUrl} controls className="max-h-96 w-full rounded-lg bg-black" />
          )}
          {previewKind === "audio" && previewBlobUrl && (
            <audio src={previewBlobUrl} controls className="w-full" />
          )}
          {previewKind === "pdf" && previewBlobUrl && (
            <iframe src={previewBlobUrl} title={previewFileName} className="h-[70vh] w-full rounded-lg border" />
          )}
          {previewKind === "other" && previewBlobUrl && (
            <div className="space-y-2 rounded-lg border border-border p-3 text-sm text-muted-foreground">
              <p>Preview not available for this file type.</p>
              <a href={previewBlobUrl} target="_blank" rel="noreferrer" className="inline-flex text-primary underline">
                Open in new tab
              </a>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => closePreview(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename</DialogTitle>
            <DialogDescription>Enter a new name</DialogDescription>
          </DialogHeader>
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleRename()} autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>Cancel</Button>
            <Button onClick={handleRename} disabled={!renameValue.trim()}>Rename</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={moveCopyOpen} onOpenChange={setMoveCopyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move / Copy Selected</DialogTitle>
            <DialogDescription>Choose action and destination folder</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="text-sm text-muted-foreground">Operation</label>
            <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={moveCopyOperation} onChange={(e) => setMoveCopyOperation(e.target.value as MoveCopyOperation)}>
              <option value="move">Move</option>
              <option value="copy">Copy</option>
            </select>
            <label className="text-sm text-muted-foreground">Destination Path</label>
            <Input value={moveCopyDestination} onChange={(e) => setMoveCopyDestination(e.target.value)} placeholder={data?.currentPath || "/"} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveCopyOpen(false)}>Cancel</Button>
            <Button onClick={handleBulkMoveCopy} disabled={selectedPaths.length === 0 || !moveCopyDestination.trim()}>Run</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteName}?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone. The file will be permanently deleted from the server.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
