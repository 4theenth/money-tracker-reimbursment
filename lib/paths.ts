import * as fs from 'fs'
import * as path from 'path'

/**
 * Returns the configured application data directory if MONEY_TRACKER_DATA_DIR is set,
 * or null when running in default web mode.
 */
export function getDataDir(): string | null {
  const envDir = process.env.MONEY_TRACKER_DATA_DIR?.trim()
  if (!envDir) {
    return null
  }
  return path.resolve(envDir)
}

/**
 * Returns the absolute directory where user uploads (receipts, company logos) are stored.
 * Defaults to `<cwd>/public/uploads` when MONEY_TRACKER_DATA_DIR is not set.
 */
export function getUploadsDir(): string {
  const dataDir = getDataDir()
  if (dataDir) {
    return path.join(dataDir, 'uploads')
  }
  return path.join(process.cwd(), 'public', 'uploads')
}

/**
 * Resolves a stored public upload URL (e.g. `/uploads/receipts/file.jpg`) or relative
 * upload path (e.g. `receipts/file.jpg`) to an absolute filesystem path inside `getUploadsDir()`.
 * Throws an Error if the path is invalid or attempts path traversal outside the uploads directory.
 */
export function resolveUploadPath(storedUrl: string): string {
  if (!storedUrl || typeof storedUrl !== 'string') {
    throw new Error('Invalid upload path')
  }

  if (storedUrl.includes('\0')) {
    throw new Error('Invalid upload path')
  }

  let decoded: string
  try {
    decoded = decodeURIComponent(storedUrl.trim())
  } catch {
    throw new Error('Invalid upload path')
  }

  // Reject backslashes, Windows drive letters, or UNC paths
  if (decoded.includes('\\') || /^[a-zA-Z]:/.test(decoded)) {
    throw new Error('Invalid upload path')
  }

  let relativePart = decoded
  if (relativePart.startsWith('/uploads/')) {
    relativePart = relativePart.slice('/uploads/'.length)
  } else if (relativePart.startsWith('uploads/')) {
    relativePart = relativePart.slice('uploads/'.length)
  } else if (relativePart.startsWith('/')) {
    throw new Error('Invalid upload path')
  }

  const segments = relativePart.split('/')
  if (segments.length === 0) {
    throw new Error('Invalid upload path')
  }

  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..' || segment.includes(':')) {
      throw new Error('Invalid upload path')
    }
  }

  const uploadsRoot = path.resolve(getUploadsDir())
  const resolvedPath = path.resolve(uploadsRoot, ...segments)
  const relativeToRoot = path.relative(uploadsRoot, resolvedPath)

  if (
    !relativeToRoot ||
    relativeToRoot.startsWith('..') ||
    path.isAbsolute(relativeToRoot)
  ) {
    throw new Error('Upload path traversal detected')
  }

  return resolvedPath
}

/**
 * Safely deletes a previously uploaded file referenced by its stored URL/path.
 * Returns true if a file was deleted, false otherwise. Never throws on missing or invalid paths.
 */
export function deleteUploadFileIfExists(storedUrl: string | null | undefined): boolean {
  if (!storedUrl) return false
  try {
    const filePath = resolveUploadPath(storedUrl)
    if (fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      fs.unlinkSync(/*turbopackIgnore: true*/ filePath)
      return true
    }
  } catch (error) {
    console.error('Failed to delete upload file:', error)
  }
  return false
}

