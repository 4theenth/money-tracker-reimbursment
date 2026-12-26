import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { execSync } from 'child_process'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createZipFromEntries, readZipEntries } from '@/desktop/zip'
import {
  applyBackupRestore,
  buildBackupZipBuffer,
  validateAndInspectBackupZip,
} from '@/desktop/backup'

function createFakeSqliteBuffer(payload = 'sample-data'): Buffer {
  const magic = Buffer.from('SQLite format 3\0', 'ascii')
  const body = Buffer.alloc(4096)
  magic.copy(body, 0)
  Buffer.from(payload, 'utf8').copy(body, 100)
  return body
}

describe('desktop/zip & desktop/backup', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-backup-test-'))
  })

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('round-trips files through createZipFromEntries and readZipEntries', () => {
    const textData = Buffer.from('Halo Money Tracker! '.repeat(50), 'utf8')
    const smallBin = Buffer.from([1, 2, 3, 4, 5])

    const zip = createZipFromEntries([
      { name: 'hello.txt', data: textData },
      { name: 'nested/bin.dat', data: smallBin },
    ])

    const entries = readZipEntries(zip)
    expect(entries).toHaveLength(2)
    expect(entries[0].name).toBe('hello.txt')
    expect(entries[0].data.equals(textData)).toBe(true)
    expect(entries[1].name).toBe('nested/bin.dat')
    expect(entries[1].data.equals(smallBin)).toBe(true)
  })

  it('rejects path traversal entries when creating ZIP', () => {
    expect(() =>
      createZipFromEntries([{ name: '../../evil.txt', data: Buffer.from('x') }])
    ).toThrow()
  })

  it('builds and validates a desktop backup ZIP and restores DB + uploads cleanly', () => {
    const srcUploads = path.join(tempDir, 'src-uploads')
    fs.mkdirSync(path.join(srcUploads, 'receipts'), { recursive: true })
    fs.writeFileSync(path.join(srcUploads, 'receipts', 'nota-1.jpg'), 'jpeg-bytes')

    const dbBuf = createFakeSqliteBuffer('tx-data-v1')
    const zipBuf = buildBackupZipBuffer({
      dbBuffer: dbBuf,
      uploadsDir: srcUploads,
      appVersion: '0.1.0',
    })

    const parsed = validateAndInspectBackupZip(zipBuf)
    expect(parsed.sourceType).toBe('desktop')
    expect(parsed.meta?.appVersion).toBe('0.1.0')
    expect(parsed.dbBuffer.equals(dbBuf)).toBe(true)
    expect(parsed.uploadFiles).toHaveLength(1)
    expect(parsed.uploadFiles[0].relativePath).toBe('receipts/nota-1.jpg')

    // Apply restore to a target userData dir with pre-existing stale files
    const targetUserData = path.join(tempDir, 'target-userData')
    fs.mkdirSync(path.join(targetUserData, 'uploads', 'receipts'), { recursive: true })
    fs.writeFileSync(path.join(targetUserData, 'money-tracker.db-wal'), 'stale-wal')
    fs.writeFileSync(path.join(targetUserData, 'uploads', 'receipts', 'old.jpg'), 'old')

    applyBackupRestore({ userDataDir: targetUserData, parsedBackup: parsed })

    expect(fs.existsSync(path.join(targetUserData, 'money-tracker.db-wal'))).toBe(false)
    expect(fs.readFileSync(path.join(targetUserData, 'money-tracker.db')).equals(dbBuf)).toBe(true)
    expect(fs.existsSync(path.join(targetUserData, 'uploads', 'receipts', 'old.jpg'))).toBe(false)
    expect(
      fs.readFileSync(path.join(targetUserData, 'uploads', 'receipts', 'nota-1.jpg'), 'utf8')
    ).toBe('jpeg-bytes')
  })

  it('accepts legacy web import ZIP (prisma/dev.db + public/uploads/) even inside a wrapper folder', () => {
    const dbBuf = createFakeSqliteBuffer('legacy-web-db')
    const zipBuf = createZipFromEntries([
      { name: 'my-web-export/prisma/dev.db', data: dbBuf },
      { name: 'my-web-export/public/uploads/company-logos/logo.png', data: Buffer.from('png-data') },
    ])

    const parsed = validateAndInspectBackupZip(zipBuf)
    expect(parsed.sourceType).toBe('web')
    expect(parsed.dbBuffer.equals(dbBuf)).toBe(true)
    expect(parsed.uploadFiles).toHaveLength(1)
    expect(parsed.uploadFiles[0].relativePath).toBe('company-logos/logo.png')
  })

  it('rejects archives that are not Money Tracker backups or have invalid SQLite headers', () => {
    const unrelatedZip = createZipFromEntries([
      { name: 'notes.txt', data: Buffer.from('hello') },
    ])
    expect(() => validateAndInspectBackupZip(unrelatedZip)).toThrow(/bukan cadangan/i)

    const fakeDbZip = createZipFromEntries([
      { name: 'money-tracker.db', data: Buffer.from('not-sqlite-header') },
    ])
    expect(() => validateAndInspectBackupZip(fakeDbZip)).toThrow(/SQLite/i)
  })

  it('interoperates with OS ZIP tools on Windows (PowerShell Compress-Archive)', () => {
    if (process.platform !== 'win32') return

    const srcDir = path.join(tempDir, 'ps-src')
    fs.mkdirSync(path.join(srcDir, 'prisma'), { recursive: true })
    fs.mkdirSync(path.join(srcDir, 'public', 'uploads', 'receipts'), { recursive: true })
    const dbBuf = createFakeSqliteBuffer('ps-archive-db')
    fs.writeFileSync(path.join(srcDir, 'prisma', 'dev.db'), dbBuf)
    fs.writeFileSync(path.join(srcDir, 'public', 'uploads', 'receipts', 'r1.jpg'), 'jpg-data')

    const psZipPath = path.join(tempDir, 'ps-backup.zip')
    execSync(
      `powershell -NoProfile -Command "Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${psZipPath}' -Force"`
    )

    const parsed = validateAndInspectBackupZip(fs.readFileSync(psZipPath))
    expect(parsed.sourceType).toBe('web')
    expect(parsed.dbBuffer.equals(dbBuf)).toBe(true)
    expect(parsed.uploadFiles).toHaveLength(1)
    expect(parsed.uploadFiles[0].relativePath).toBe('receipts/r1.jpg')
  })
})
