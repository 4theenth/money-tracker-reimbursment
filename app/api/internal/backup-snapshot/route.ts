import { NextRequest, NextResponse } from 'next/server'
import * as fs from 'fs'
import * as path from 'path'
import { prisma } from '@/lib/prisma'
import { getDataDir } from '@/lib/paths'

/**
 * Internal desktop-only endpoint that creates a consistent SQLite snapshot using VACUUM INTO
 * while the server is running. Protected by MONEY_TRACKER_DESKTOP_TOKEN header.
 */
export async function POST(request: NextRequest) {
  const expectedToken = process.env.MONEY_TRACKER_DESKTOP_TOKEN
  const providedToken = request.headers.get('x-desktop-token')

  if (!expectedToken || providedToken !== expectedToken) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const dataDir = getDataDir()
  if (!dataDir) {
    return NextResponse.json(
      { error: 'Backup snapshot requires MONEY_TRACKER_DATA_DIR' },
      { status: 400 }
    )
  }

  try {
    const backupsDir = path.join(dataDir, 'backups')
    if (!fs.existsSync(/*turbopackIgnore: true*/ backupsDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ backupsDir, { recursive: true })
    }

    const fileName = `.snapshot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`
    const snapshotPath = path.join(backupsDir, fileName)

    if (fs.existsSync(/*turbopackIgnore: true*/ snapshotPath)) {
      fs.rmSync(/*turbopackIgnore: true*/ snapshotPath, { force: true })
    }

    await prisma.$executeRawUnsafe('VACUUM INTO ?', snapshotPath)

    return NextResponse.json({ snapshotPath })
  } catch (error) {
    console.error('Error creating SQLite backup snapshot:', error)
    return NextResponse.json(
      { error: 'Gagal membuat snapshot database' },
      { status: 500 }
    )
  }
}
