import * as net from 'net'
import { describe, expect, it } from 'vitest'
import {
  compareVersions,
  normalizeVersion,
  parseLatestReleasePayload,
  selectInstallerAsset,
} from '@/desktop/version'
import { findFreePort } from '@/desktop/server'

describe('desktop/version', () => {
  it('normalizes version tags cleanly', () => {
    expect(normalizeVersion('v1.2.3')).toBe('1.2.3')
    expect(normalizeVersion(' V0.1.0+build1 ')).toBe('0.1.0')
  })

  it('compares semantic versions accurately', () => {
    expect(compareVersions('1.1.0', '1.0.9')).toBe(1)
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0)
    expect(compareVersions('0.9.5', '1.0.0')).toBe(-1)
    expect(compareVersions('1.0.0', '1.0.0-beta.1')).toBe(1)
    expect(compareVersions('1.0.0-beta.2', '1.0.0-beta.1')).toBe(1)
    expect(compareVersions('invalid', '1.0.0')).toBe(0)
  })

  it('selects Windows installer .exe asset when available', () => {
    const url = selectInstallerAsset([
      { name: 'SHA256SUMS.txt', browser_download_url: 'https://example.com/SHA256SUMS.txt' },
      { name: 'Money-Tracker-Setup-1.0.0.exe', browser_download_url: 'https://example.com/Money-Tracker-Setup-1.0.0.exe' },
    ])
    expect(url).toBe('https://example.com/Money-Tracker-Setup-1.0.0.exe')
    expect(selectInstallerAsset([])).toBeNull()
  })

  it('parses GitHub Releases API payload and falls back to html_url when no exe asset exists', () => {
    const parsed = parseLatestReleasePayload(
      {
        tag_name: 'v1.2.0',
        name: 'Money Tracker v1.2.0',
        body: 'Perbaikan ekspor laporan',
        html_url: 'https://github.com/4theenth/money-tracker-reimbursment/releases/tag/v1.2.0',
        assets: [],
      },
      'https://github.com/4theenth/money-tracker-reimbursment/releases/latest'
    )

    expect(parsed).not.toBeNull()
    expect(parsed!.version).toBe('1.2.0')
    expect(parsed!.downloadUrl).toBe(
      'https://github.com/4theenth/money-tracker-reimbursment/releases/tag/v1.2.0'
    )
    expect(parseLatestReleasePayload({}, 'https://example.com')).toBeNull()
  })

  it('reuses a preferred localhost port when free and falls back when occupied', async () => {
    const blocker = net.createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', () => resolve()))
    const busyAddr = blocker.address()
    const busyPort = typeof busyAddr === 'object' && busyAddr ? busyAddr.port : 0

    try {
      // Occupied preferred port must fall back to a different free port
      const fallbackPort = await findFreePort(busyPort)
      expect(fallbackPort).toBeGreaterThan(0)
      expect(fallbackPort).not.toBe(busyPort)
    } finally {
      await new Promise<void>((resolve) => blocker.close(() => resolve()))
    }

    // Now that the port is released, requesting it should reuse it
    const reusedPort = await findFreePort(busyPort)
    expect(reusedPort).toBe(busyPort)
  })
})
