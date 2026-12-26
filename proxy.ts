import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const DESKTOP_COOKIE_NAME = 'mt_desktop_token'
const DESKTOP_HEADER_NAME = 'x-desktop-token'

/**
 * In desktop mode (MONEY_TRACKER_DESKTOP_TOKEN set by Electron), requires every
 * API and upload request to carry the per-session desktop token cookie or header.
 * In web mode (env unset), passes all requests through unchanged.
 */
export function proxy(request: NextRequest) {
  const expectedToken = process.env.MONEY_TRACKER_DESKTOP_TOKEN
  if (!expectedToken) {
    return NextResponse.next()
  }

  const cookieToken = request.cookies.get(DESKTOP_COOKIE_NAME)?.value
  const headerToken = request.headers.get(DESKTOP_HEADER_NAME)

  if (cookieToken === expectedToken || headerToken === expectedToken) {
    return NextResponse.next()
  }

  return NextResponse.json(
    { error: 'Akses ditolak: permintaan hanya diizinkan dari aplikasi Money Tracker.' },
    { status: 403 }
  )
}

export const config = {
  matcher: ['/api/:path*', '/uploads/:path*'],
}
