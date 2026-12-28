import { app, dialog, shell, type BrowserWindow } from 'electron'
import {
  compareVersions,
  parseLatestReleasePayload,
  type GitHubReleasePayload,
} from './version'

export const GITHUB_REPO = '4theenth/money-tracker-reimbursment'
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`
const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`
const RELEASES_PAGE_URL = `${GITHUB_REPO_URL}/releases/latest`

export interface CheckUpdateOptions {
  manual: boolean
  parentWindow?: BrowserWindow | null
  showUpToDateDialog?: boolean
}

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'no-release' | 'error'
  currentVersion: string
  latestVersion?: string
  downloadUrl?: string
  message: string
}

/**
 * Checks GitHub Releases for a newer version of Money Tracker and prompts
 * the user with a download option when an update is available.
 */
export async function checkForUpdates({
  manual,
  parentWindow,
  showUpToDateDialog = true,
}: CheckUpdateOptions): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion()

  try {
    const response = await fetch(LATEST_RELEASE_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Money-Tracker-Desktop/${currentVersion}`,
      },
      signal: AbortSignal.timeout(8000),
    })

    if (response.status === 404) {
      const message = `Versi terpasang saat ini v${currentVersion}. Belum ada rilis publik yang tersedia di GitHub.`
      if (manual && showUpToDateDialog) {
        await showInfo(parentWindow, 'Belum Ada Rilis', message)
      }
      return { status: 'no-release', currentVersion, message }
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const payload = (await response.json()) as GitHubReleasePayload
    const latest = parseLatestReleasePayload(payload, RELEASES_PAGE_URL)

    if (!latest) {
      const message = `Versi terpasang saat ini v${currentVersion}. Informasi rilis terbaru belum tersedia.`
      if (manual && showUpToDateDialog) {
        await showInfo(parentWindow, 'Cek Pembaruan', message)
      }
      return { status: 'no-release', currentVersion, message }
    }

    if (compareVersions(latest.version, currentVersion) > 0) {
      const detailLines = [
        `Versi terpasang: v${currentVersion}`,
        `Versi terbaru: v${latest.version}`,
        '',
        'Data keuangan dan foto struk Anda tetap aman saat memasang versi baru di atas versi lama.',
      ]

      if (latest.notes) {
        detailLines.push('', 'Catatan rilis:', latest.notes)
      }

      const opts: Electron.MessageBoxOptions = {
        type: 'info',
        title: 'Pembaruan Tersedia',
        message: `Money Tracker v${latest.version} tersedia untuk diunduh.`,
        detail: detailLines.join('\n'),
        buttons: ['Unduh Pembaruan', 'Nanti'],
        defaultId: 0,
        cancelId: 1,
      }

      const result = parentWindow
        ? await dialog.showMessageBox(parentWindow, opts)
        : await dialog.showMessageBox(opts)

      if (result.response === 0) {
        await shell.openExternal(latest.downloadUrl)
      }

      return {
        status: 'update-available',
        currentVersion,
        latestVersion: latest.version,
        downloadUrl: latest.downloadUrl,
        message: `Money Tracker v${latest.version} tersedia untuk diunduh.`,
      }
    }

    const message = `Anda sudah menggunakan versi terbaru Money Tracker (v${currentVersion}).`
    if (manual && showUpToDateDialog) {
      await showInfo(parentWindow, 'Aplikasi Sudah Terbaru', message)
    }
    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion: latest.version,
      message,
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Koneksi gagal'
    const message = `Tidak dapat terhubung ke GitHub (${msg}). Pastikan koneksi internet aktif.`
    if (manual && showUpToDateDialog) {
      await showInfo(parentWindow, 'Gagal Mengecek Pembaruan', message)
    }
    return { status: 'error', currentVersion, message }
  }
}

async function showInfo(
  parentWindow: BrowserWindow | null | undefined,
  title: string,
  message: string
): Promise<void> {
  const opts: Electron.MessageBoxOptions = {
    type: 'info',
    title,
    message,
    buttons: ['OK'],
  }
  if (parentWindow) {
    await dialog.showMessageBox(parentWindow, opts)
  } else {
    await dialog.showMessageBox(opts)
  }
}
