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
}

/**
 * Checks GitHub Releases for a newer version of Money Tracker and prompts
 * the user with a download option when an update is available.
 */
export async function checkForUpdates({
  manual,
  parentWindow,
}: CheckUpdateOptions): Promise<void> {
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
      if (manual) {
        await showInfo(
          parentWindow,
          'Belum Ada Rilis',
          `Versi terpasang saat ini adalah v${currentVersion}. Belum ada rilis publik yang tersedia di GitHub.`
        )
      }
      return
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const payload = (await response.json()) as GitHubReleasePayload
    const latest = parseLatestReleasePayload(payload, RELEASES_PAGE_URL)

    if (!latest) {
      if (manual) {
        await showInfo(
          parentWindow,
          'Cek Pembaruan',
          `Versi terpasang saat ini adalah v${currentVersion}. Informasi rilis terbaru belum tersedia.`
        )
      }
      return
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
      return
    }

    if (manual) {
      await showInfo(
        parentWindow,
        'Aplikasi Sudah Terbaru',
        `Anda sudah menggunakan versi terbaru Money Tracker (v${currentVersion}).`
      )
    }
  } catch (error) {
    if (manual) {
      const msg = error instanceof Error ? error.message : 'Koneksi gagal'
      await showInfo(
        parentWindow,
        'Gagal Mengecek Pembaruan',
        `Tidak dapat terhubung ke GitHub untuk mengecek pembaruan (${msg}). Pastikan koneksi internet aktif.`
      )
    }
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
