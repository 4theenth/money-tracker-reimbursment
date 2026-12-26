import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  deleteUploadFileIfExists,
  getDataDir,
  getUploadsDir,
  resolveUploadPath,
} from '@/lib/paths'

describe('lib/paths', () => {
  const originalDataDir = process.env.MONEY_TRACKER_DATA_DIR
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-paths-test-'))
  })

  afterEach(() => {
    if (originalDataDir === undefined) {
      delete process.env.MONEY_TRACKER_DATA_DIR
    } else {
      process.env.MONEY_TRACKER_DATA_DIR = originalDataDir
    }
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('falls back to project public/uploads when MONEY_TRACKER_DATA_DIR is unset', () => {
    delete process.env.MONEY_TRACKER_DATA_DIR
    expect(getDataDir()).toBeNull()
    expect(getUploadsDir()).toBe(path.join(process.cwd(), 'public', 'uploads'))
  })

  it('uses MONEY_TRACKER_DATA_DIR/uploads when configured', () => {
    process.env.MONEY_TRACKER_DATA_DIR = tempDir
    expect(getDataDir()).toBe(path.resolve(tempDir))
    expect(getUploadsDir()).toBe(path.join(path.resolve(tempDir), 'uploads'))
  })

  it('resolves valid upload URLs inside uploads directory', () => {
    process.env.MONEY_TRACKER_DATA_DIR = tempDir
    const resolved = resolveUploadPath('/uploads/receipts/sample.jpg')
    expect(resolved).toBe(path.join(path.resolve(tempDir), 'uploads', 'receipts', 'sample.jpg'))
  })

  it('rejects path traversal, drive letters, backslashes, and null bytes', () => {
    process.env.MONEY_TRACKER_DATA_DIR = tempDir

    const malicious = [
      '/uploads/../../prisma/dev.db',
      '/uploads/%2e%2e/%2e%2e/secret.txt',
      'receipts/../../dev.db',
      'C:\\Windows\\System32\\cmd.exe',
      '/uploads/receipts\\evil.jpg',
      '/uploads/receipts/a\0.jpg',
      '/etc/passwd',
      '',
    ]

    for (const input of malicious) {
      expect(() => resolveUploadPath(input)).toThrow()
    }
  })

  it('deletes existing upload files safely and ignores missing or invalid paths', () => {
    process.env.MONEY_TRACKER_DATA_DIR = tempDir
    const receiptsDir = path.join(tempDir, 'uploads', 'receipts')
    fs.mkdirSync(receiptsDir, { recursive: true })
    const filePath = path.join(receiptsDir, 'test.jpg')
    fs.writeFileSync(filePath, 'dummy')

    expect(deleteUploadFileIfExists('/uploads/receipts/test.jpg')).toBe(true)
    expect(fs.existsSync(filePath)).toBe(false)
    expect(deleteUploadFileIfExists('/uploads/receipts/test.jpg')).toBe(false)
    expect(deleteUploadFileIfExists('/uploads/../../prisma/dev.db')).toBe(false)
    expect(deleteUploadFileIfExists(null)).toBe(false)
  })
})
