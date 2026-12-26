import * as fs from 'fs'
import * as path from 'path'
import { createZipFromEntries, readZipEntries, type ZipEntry } from './zip'

const SQLITE_HEADER_MAGIC = Buffer.from('SQLite format 3\0', 'ascii')
const MAX_DAILY_AUTO_BACKUPS = 7
const MAX_PRE_RESTORE_BACKUPS = 5

export interface BackupMeta {
  app: 'money-tracker'
  formatVersion: 1
  appVersion: string
  createdAt: string
}

export interface ParsedBackupArchive {
  dbBuffer: Buffer
  uploadFiles: Array<{ relativePath: string; data: Buffer }>
  sourceType: 'desktop' | 'web'
  meta: BackupMeta | null
}

function collectFilesRecursively(baseDir: string, prefix = ''): ZipEntry[] {
  if (!fs.existsSync(baseDir)) return []
  const result: ZipEntry[] = []

  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const fullPath = path.join(baseDir, entry.name)
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      result.push(...collectFilesRecursively(fullPath, relPath))
    } else if (entry.isFile()) {
      result.push({
        name: relPath,
        data: fs.readFileSync(fullPath),
      })
    }
  }

  return result
}

export function isValidSqliteBuffer(buffer: Buffer): boolean {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100) {
    return false
  }
  return buffer.subarray(0, SQLITE_HEADER_MAGIC.length).equals(SQLITE_HEADER_MAGIC)
}

/**
 * Inspects and validates a backup ZIP archive.
 * Supports both Money Tracker Desktop backups (money-tracker.db + uploads/)
 * and legacy web import archives (prisma/dev.db or dev.db + public/uploads/ or uploads/).
 */
export function validateAndInspectBackupZip(zipBuffer: Buffer): ParsedBackupArchive {
  const rawEntries = readZipEntries(zipBuffer)
  if (rawEntries.length === 0) {
    throw new Error('Arsip cadangan kosong')
  }

  // Allow users to zip a single top-level folder containing the backup/web files
  const entries = stripSingleWrapperFolderIfPresent(rawEntries)

  let dbEntry: ZipEntry | undefined
  let sourceType: 'desktop' | 'web' = 'desktop'

  dbEntry = entries.find((e) => e.name.toLowerCase() === 'money-tracker.db')
  if (!dbEntry) {
    dbEntry = entries.find(
      (e) =>
        e.name.toLowerCase() === 'prisma/dev.db' ||
        e.name.toLowerCase() === 'dev.db'
    )
    if (dbEntry) {
      sourceType = 'web'
    }
  }

  if (!dbEntry) {
    throw new Error(
      'Arsip ini bukan cadangan Money Tracker yang valid (tidak ditemukan money-tracker.db maupun prisma/dev.db).'
    )
  }

  if (!isValidSqliteBuffer(dbEntry.data)) {
    throw new Error('File database di dalam arsip bukan file SQLite yang valid.')
  }

  let meta: BackupMeta | null = null
  const metaEntry = entries.find((e) => e.name.toLowerCase() === 'backup-meta.json')
  if (metaEntry) {
    try {
      const parsed = JSON.parse(metaEntry.data.toString('utf8')) as Partial<BackupMeta>
      if (parsed && parsed.app === 'money-tracker') {
        meta = {
          app: 'money-tracker',
          formatVersion: 1,
          appVersion: String(parsed.appVersion || 'unknown'),
          createdAt: String(parsed.createdAt || ''),
        }
      }
    } catch {
      // Ignore malformed metadata if DB itself is valid
    }
  }

  const uploadFiles: Array<{ relativePath: string; data: Buffer }> = []
  for (const entry of entries) {
    const lower = entry.name.toLowerCase()
    let relUnderUploads: string | null = null
    if (lower.startsWith('uploads/')) {
      relUnderUploads = entry.name.slice('uploads/'.length)
    } else if (lower.startsWith('public/uploads/')) {
      relUnderUploads = entry.name.slice('public/uploads/'.length)
    }

    if (relUnderUploads && !relUnderUploads.endsWith('/')) {
      uploadFiles.push({
        relativePath: relUnderUploads,
        data: entry.data,
      })
    }
  }

  return {
    dbBuffer: dbEntry.data,
    uploadFiles,
    sourceType,
    meta,
  }
}

function stripSingleWrapperFolderIfPresent(entries: ZipEntry[]): ZipEntry[] {
  // If any known root file is already at root, keep as-is
  const hasKnownRoot = entries.some((e) => {
    const lower = e.name.toLowerCase()
    return (
      lower === 'money-tracker.db' ||
      lower === 'prisma/dev.db' ||
      lower === 'dev.db' ||
      lower === 'backup-meta.json'
    )
  })
  if (hasKnownRoot) return entries

  const firstSegments = new Set(entries.map((e) => e.name.split('/')[0]))
  if (firstSegments.size === 1) {
    const prefix = `${Array.from(firstSegments)[0]}/`
    if (entries.every((e) => e.name.startsWith(prefix))) {
      return entries.map((e) => ({
        name: e.name.slice(prefix.length),
        data: e.data,
      }))
    }
  }

  return entries
}

export function buildBackupZipBuffer(options: {
  dbBuffer: Buffer
  uploadsDir: string
  appVersion: string
}): Buffer {
  const meta: BackupMeta = {
    app: 'money-tracker',
    formatVersion: 1,
    appVersion: options.appVersion,
    createdAt: new Date().toISOString(),
  }

  const entries: ZipEntry[] = [
    { name: 'money-tracker.db', data: options.dbBuffer },
    { name: 'backup-meta.json', data: Buffer.from(JSON.stringify(meta, null, 2), 'utf8') },
    ...collectFilesRecursively(options.uploadsDir, 'uploads'),
  ]

  return createZipFromEntries(entries)
}

/**
 * Requests a consistent SQLite VACUUM INTO snapshot from the running local server,
 * bundles it with uploads/ and metadata, and writes the ZIP atomically.
 */
export async function createLiveBackupZip(options: {
  userDataDir: string
  serverUrl: string
  desktopToken: string
  appVersion: string
  outputZipPath: string
}): Promise<void> {
  const res = await fetch(`${options.serverUrl}/api/internal/backup-snapshot`, {
    method: 'POST',
    headers: {
      'x-desktop-token': options.desktopToken,
    },
    signal: AbortSignal.timeout(30000),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Gagal membuat snapshot database (HTTP ${res.status}): ${errText}`)
  }

  const json = (await res.json()) as { snapshotPath?: string }
  if (!json.snapshotPath || !fs.existsSync(json.snapshotPath)) {
    throw new Error('File snapshot database tidak ditemukan')
  }

  try {
    const dbBuffer = fs.readFileSync(json.snapshotPath)
    const zipBuffer = buildBackupZipBuffer({
      dbBuffer,
      uploadsDir: path.join(options.userDataDir, 'uploads'),
      appVersion: options.appVersion,
    })

    fs.mkdirSync(path.dirname(options.outputZipPath), { recursive: true })
    const tmpPath = `${options.outputZipPath}.tmp`
    fs.writeFileSync(tmpPath, zipBuffer)
    fs.renameSync(tmpPath, options.outputZipPath)
  } finally {
    try {
      fs.rmSync(json.snapshotPath, { force: true })
    } catch {
      // Non-fatal temp cleanup error
    }
  }
}

export function formatDateStamp(date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function formatDateTimeStamp(date = new Date()): string {
  return [
    formatDateStamp(date),
    '-',
    String(date.getHours()).padStart(2, '0'),
    String(date.getMinutes()).padStart(2, '0'),
    String(date.getSeconds()).padStart(2, '0'),
  ].join('')
}

function pruneFilesByPrefix(dir: string, prefix: string, suffix: string, keepCount: number): void {
  if (!fs.existsSync(dir)) return
  const matching = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(prefix) && name.endsWith(suffix))
    .sort((a, b) => b.localeCompare(a))

  for (const oldName of matching.slice(keepCount)) {
    try {
      fs.rmSync(path.join(dir, oldName), { force: true })
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Saves at most one daily automatic backup ZIP in <userData>/backups/
 * and retains the 7 most recent daily backups.
 */
export async function runDailyAutoBackup(options: {
  userDataDir: string
  serverUrl: string
  desktopToken: string
  appVersion: string
}): Promise<string | null> {
  const dbPath = path.join(options.userDataDir, 'money-tracker.db')
  if (!fs.existsSync(dbPath)) {
    return null
  }

  const backupsDir = path.join(options.userDataDir, 'backups')
  const todayFile = path.join(backupsDir, `auto-backup-${formatDateStamp()}.zip`)
  if (fs.existsSync(todayFile)) {
    return null
  }

  await createLiveBackupZip({
    userDataDir: options.userDataDir,
    serverUrl: options.serverUrl,
    desktopToken: options.desktopToken,
    appVersion: options.appVersion,
    outputZipPath: todayFile,
  })

  pruneFilesByPrefix(backupsDir, 'auto-backup-', '.zip', MAX_DAILY_AUTO_BACKUPS)
  return todayFile
}

/**
 * Creates a safety backup before overwriting data during restore.
 */
export async function createPreRestoreBackup(options: {
  userDataDir: string
  serverUrl: string
  desktopToken: string
  appVersion: string
}): Promise<string | null> {
  const dbPath = path.join(options.userDataDir, 'money-tracker.db')
  if (!fs.existsSync(dbPath)) {
    return null
  }

  const backupsDir = path.join(options.userDataDir, 'backups')
  const backupFile = path.join(backupsDir, `pre-restore-${formatDateTimeStamp()}.zip`)

  await createLiveBackupZip({
    userDataDir: options.userDataDir,
    serverUrl: options.serverUrl,
    desktopToken: options.desktopToken,
    appVersion: options.appVersion,
    outputZipPath: backupFile,
  })

  pruneFilesByPrefix(backupsDir, 'pre-restore-', '.zip', MAX_PRE_RESTORE_BACKUPS)
  return backupFile
}

/**
 * Replaces the SQLite database and uploads directory in userData while the server is stopped.
 */
export function applyBackupRestore(options: {
  userDataDir: string
  parsedBackup: ParsedBackupArchive
}): void {
  fs.mkdirSync(options.userDataDir, { recursive: true })

  const dbPath = path.join(options.userDataDir, 'money-tracker.db')
  const tmpDbPath = `${dbPath}.restore-tmp`

  // Remove any leftover SQLite WAL/SHM/journal sidecar files from the previous DB
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const sidecar = `${dbPath}${suffix}`
    if (fs.existsSync(sidecar)) {
      fs.rmSync(sidecar, { force: true })
    }
  }

  fs.writeFileSync(tmpDbPath, options.parsedBackup.dbBuffer)
  fs.renameSync(tmpDbPath, dbPath)

  // Replace uploads folder atomically via staging directory
  const uploadsDir = path.join(options.userDataDir, 'uploads')
  const stagingDir = path.join(options.userDataDir, `uploads.restore-${Date.now()}`)
  const backupOldDir = path.join(options.userDataDir, `uploads.old-${Date.now()}`)

  fs.mkdirSync(stagingDir, { recursive: true })
  const resolvedStaging = path.resolve(stagingDir)

  for (const file of options.parsedBackup.uploadFiles) {
    const destPath = path.resolve(resolvedStaging, file.relativePath)
    const rel = path.relative(resolvedStaging, destPath)
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      continue
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true })
    fs.writeFileSync(destPath, file.data)
  }

  if (fs.existsSync(uploadsDir)) {
    fs.renameSync(uploadsDir, backupOldDir)
  }
  fs.renameSync(stagingDir, uploadsDir)

  if (fs.existsSync(backupOldDir)) {
    fs.rmSync(backupOldDir, { recursive: true, force: true })
  }
}
