import { NextRequest, NextResponse } from 'next/server'
import * as fs from 'fs'
import * as path from 'path'
import { resolveUploadPath } from '@/lib/paths'

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

interface RouteContext {
  params: Promise<{ path: string[] }>
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const rawPathname = request.nextUrl.pathname
    if (
      rawPathname.includes('..') ||
      rawPathname.toLowerCase().includes('%2e') ||
      rawPathname.toLowerCase().includes('%5c')
    ) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    const { path: segments } = await context.params
    if (!Array.isArray(segments) || segments.length === 0) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    for (const seg of segments) {
      if (!seg || seg === '.' || seg === '..' || seg.includes('/') || seg.includes('\\')) {
        return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
      }
    }

    let filePath: string
    try {
      filePath = resolveUploadPath(`/uploads/${segments.join('/')}`)
    } catch {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    const stat = fs.statSync(filePath)
    if (!stat.isFile()) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    const ext = path.extname(filePath).toLowerCase()
    const contentType = MIME_TYPES[ext] || 'application/octet-stream'
    const fileBuffer = fs.readFileSync(filePath)

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Error serving upload file:', error)
    return NextResponse.json(
      { error: 'Failed to read file' },
      { status: 500 }
    )
  }
}

