'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  Wallet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useNotification } from '@/contexts/NotificationContext'
import ThemeToggle from '@/components/ThemeToggle'
import FeatureGuideButton from '@/components/FeatureGuide'
import OpeningBalanceEditor from '@/components/OpeningBalanceEditor'
import { resetAllFeatureGuides } from '@/lib/feature-guides'
import {
  getDesktopBridge,
  type DesktopAppInfo,
  type DesktopUpdateResult,
} from '@/lib/desktop-bridge'

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const CARD = 'bg-surface rounded-xl border border-gray-200 dark:border-gray-700 p-5 md:p-6'

export default function PengaturanPage() {
  const { showSuccess, showError, showInfo } = useNotification()
  const [isDesktop, setIsDesktop] = useState(false)
  const [appInfo, setAppInfo] = useState<DesktopAppInfo | null>(null)
  const [zoomPercent, setZoomPercent] = useState(100)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [updateResult, setUpdateResult] = useState<DesktopUpdateResult | null>(null)

  const refreshAppInfo = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge) {
      setIsDesktop(false)
      return
    }
    setIsDesktop(true)
    try {
      const info = await bridge.getAppInfo()
      setAppInfo(info)
      setZoomPercent(info.zoomPercent)
    } catch (error) {
      console.error('Failed to load desktop app info:', error)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshAppInfo()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshAppInfo])

  const handleBackup = async () => {
    const bridge = getDesktopBridge()
    if (!bridge) return
    setBusyAction('backup')
    try {
      const res = await bridge.backupData()
      if (res.canceled) return
      if (res.ok) {
        showSuccess('Cadangan data berhasil disimpan!')
        void refreshAppInfo()
      } else {
        showError(res.error || 'Gagal mencadangkan data')
      }
    } catch {
      showError('Gagal mencadangkan data')
    } finally {
      setBusyAction(null)
    }
  }

  const handleRestore = async () => {
    const bridge = getDesktopBridge()
    if (!bridge) return
    setBusyAction('restore')
    try {
      const res = await bridge.restoreData()
      if (res.canceled) return
      if (!res.ok) {
        showError(res.error || 'Gagal memulihkan data')
      }
    } catch {
      showError('Gagal memulihkan data')
    } finally {
      setBusyAction(null)
    }
  }

  const handleZoom = async (action: 'in' | 'out' | 'reset') => {
    const bridge = getDesktopBridge()
    if (!bridge) return
    try {
      const next =
        action === 'in'
          ? await bridge.zoomIn()
          : action === 'out'
          ? await bridge.zoomOut()
          : await bridge.zoomReset()
      setZoomPercent(next)
    } catch {
      showError('Gagal mengubah skala tampilan')
    }
  }

  const handleCheckUpdates = async () => {
    const bridge = getDesktopBridge()
    if (!bridge) return
    setBusyAction('update')
    try {
      const res = await bridge.checkForUpdates()
      setUpdateResult(res)
      if (res.status === 'up-to-date' || res.status === 'no-release') {
        showInfo(res.message)
      } else if (res.status === 'error') {
        showError(res.message)
      }
    } catch {
      showError('Gagal memeriksa pembaruan')
    } finally {
      setBusyAction(null)
    }
  }

  const handleResetGuides = async () => {
    await resetAllFeatureGuides()
    showSuccess('Panduan awal semua fitur direset. Panduan akan muncul lagi saat Anda membuka tiap halaman.')
  }

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-8 pt-6 md:pt-8 pb-16 text-ink">
      <header className="mb-6">
        <div className="flex items-center gap-2.5">
          <h1 className="text-3xl font-bold">Pengaturan</h1>
          <FeatureGuideButton featureId="pengaturan" />
        </div>
        <p className="text-ink-muted mt-1">
          Kelola data lokal, cadangan, tampilan layar, dan pembaruan aplikasi
        </p>
      </header>

      {!isDesktop && (
        <div className="mb-6 rounded-xl border border-accent/30 bg-status-info-light px-4 py-3 text-sm text-ink">
          Anda sedang membuka Money Tracker dalam <strong>mode web browser</strong>. Kontrol cadangan `.zip`, folder lokal, zoom jendela, dan cek pembaruan aktif otomatis saat dijalankan lewat aplikasi <strong>Money Tracker Desktop</strong>.
        </div>
      )}

      <div className="space-y-5">
        {/* 0. Saldo Awal Rekening (aktif di mode Desktop maupun Web) */}
        <section aria-labelledby="section-opening-balance" className={CARD}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-lg bg-status-info-light text-accent shrink-0">
                <Wallet aria-hidden="true" className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="section-opening-balance" className="text-lg font-semibold">
                    Saldo Awal Rekening
                  </h2>
                  <FeatureGuideButton
                    featureId="pengaturan-saldo-awal"
                    autoShow={false}
                    size="sm"
                    label="Panduan Saldo Awal Rekening"
                  />
                </div>
                <p className="text-sm text-ink-muted">
                  Tetapkan saldo awal dompet dan setiap rekening bank sebelum pencatatan transaksi dimulai
                </p>
              </div>
            </div>
          </div>

          <OpeningBalanceEditor />
        </section>

        {/* 1. Data & Cadangan (pengganti menu Berkas) */}
        <section aria-labelledby="section-data" className={CARD}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-lg bg-status-info-light text-accent shrink-0">
                <HardDrive aria-hidden="true" className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="section-data" className="text-lg font-semibold">
                    Data &amp; Cadangan
                  </h2>
                  <FeatureGuideButton
                    featureId="pengaturan-data"
                    autoShow={false}
                    size="sm"
                    label="Panduan Data & Cadangan"
                  />
                </div>
                <p className="text-sm text-ink-muted">
                  Cadangkan database &amp; foto struk ke `.zip`, pulihkan cadangan, atau impor data dari versi web lama
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <button
              type="button"
              data-guide="settings-backup-btn"
              onClick={handleBackup}
              disabled={!isDesktop || busyAction !== null}
              className="flex items-center justify-center gap-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Download aria-hidden="true" className="size-4" />
              {busyAction === 'backup' ? 'Mencadangkan...' : 'Cadangkan Data (.zip)'}
            </button>

            <button
              type="button"
              data-guide="settings-restore-btn"
              onClick={handleRestore}
              disabled={!isDesktop || busyAction !== null}
              className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-paper hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 text-ink px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Upload aria-hidden="true" className="size-4" />
              {busyAction === 'restore' ? 'Memulihkan...' : 'Pulihkan Data / Impor Web'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            <button
              type="button"
              onClick={() => void getDesktopBridge()?.openDataFolder()}
              disabled={!isDesktop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <FolderOpen aria-hidden="true" className="size-3.5 text-accent" />
              Buka Folder Data
            </button>

            <button
              type="button"
              onClick={() => void getDesktopBridge()?.openBackupsFolder()}
              disabled={!isDesktop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <FolderOpen aria-hidden="true" className="size-3.5 text-accent" />
              Buka Folder Cadangan
            </button>
          </div>

          {appInfo && (
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg bg-paper p-3 text-xs">
              <div className="sm:col-span-3">
                <dt className="text-ink-muted">Lokasi folder data lokal</dt>
                <dd className="mt-0.5 font-medium break-all">{appInfo.userDataDir}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Ukuran database</dt>
                <dd className="mt-0.5 font-semibold">{formatBytes(appInfo.dbSizeBytes)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Cadangan otomatis harian</dt>
                <dd className="mt-0.5 font-semibold">{appInfo.autoBackupCount} / 7 hari tersimpan</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Status penyimpanan</dt>
                <dd className="mt-0.5 font-semibold text-income">100% Lokal (Offline)</dd>
              </div>
            </dl>
          )}
        </section>

        {/* 2. Tampilan & Panduan (pengganti menu Tampilan) */}
        <section aria-labelledby="section-tampilan" className={CARD}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-lg bg-status-info-light text-accent shrink-0">
                <Monitor aria-hidden="true" className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="section-tampilan" className="text-lg font-semibold">
                    Tampilan &amp; Panduan
                  </h2>
                  <FeatureGuideButton
                    featureId="pengaturan-tampilan"
                    autoShow={false}
                    size="sm"
                    label="Panduan Tampilan"
                  />
                </div>
                <p className="text-sm text-ink-muted">
                  Sesuaikan tema warna, skala tampilan layar, dan panduan penggunaan fitur
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-gray-700">
              <div>
                <p className="text-sm font-medium">Tema Warna</p>
                <p className="text-xs text-ink-muted">Pilih tampilan terang, gelap, atau ikuti tema Windows</p>
              </div>
              <div className="w-full sm:w-56">
                <ThemeToggle />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-gray-700">
              <div>
                <p className="text-sm font-medium">Skala Tampilan (Zoom)</p>
                <p className="text-xs text-ink-muted">
                  Shortcut: Ctrl++ (perbesar), Ctrl+- (perkecil), Ctrl+0 (normal), Ctrl+R (muat ulang)
                </p>
              </div>
              <div data-guide="settings-zoom-controls" className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleZoom('out')}
                  disabled={!isDesktop}
                  aria-label="Perkecil tampilan"
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ZoomOut aria-hidden="true" className="size-3.5" />
                  Perkecil
                </button>
                <button
                  type="button"
                  onClick={() => void handleZoom('reset')}
                  disabled={!isDesktop}
                  title="Kembalikan ke 100%"
                  className="rounded-lg bg-paper px-3 py-1.5 text-xs font-semibold text-ink border border-gray-200 dark:border-gray-700 hover:border-accent disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {zoomPercent}%
                </button>
                <button
                  type="button"
                  onClick={() => void handleZoom('in')}
                  disabled={!isDesktop}
                  aria-label="Perbesar tampilan"
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ZoomIn aria-hidden="true" className="size-3.5" />
                  Perbesar
                </button>
                <button
                  type="button"
                  onClick={() => void getDesktopBridge()?.reloadWindow()}
                  disabled={!isDesktop}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw aria-hidden="true" className="size-3.5" />
                  Muat Ulang
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Panduan Awal Per Fitur</p>
                <p className="text-xs text-ink-muted">
                  Anda selalu bisa klik ikon ⓘ di tiap halaman, atau reset agar panduan muncul otomatis lagi
                </p>
              </div>
              <button
                type="button"
                data-guide="settings-reset-guides-btn"
                onClick={handleResetGuides}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-paper transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw aria-hidden="true" className="size-3.5 text-accent" />
                Tampilkan Ulang Panduan Awal
              </button>
            </div>
          </div>
        </section>

        {/* 3. Bantuan & Pembaruan (pengganti menu Bantuan) */}
        <section aria-labelledby="section-bantuan" className={CARD}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-lg bg-status-info-light text-accent shrink-0">
                <ShieldCheck aria-hidden="true" className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="section-bantuan" className="text-lg font-semibold">
                    Bantuan &amp; Pembaruan
                  </h2>
                  <FeatureGuideButton
                    featureId="pengaturan-bantuan"
                    autoShow={false}
                    size="sm"
                    label="Panduan Bantuan & Pembaruan"
                  />
                </div>
                <p className="text-sm text-ink-muted">
                  Periksa pembaruan versi terbaru dari GitHub, buka log teknis, dan informasi aplikasi
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <button
              type="button"
              data-guide="settings-update-btn"
              onClick={handleCheckUpdates}
              disabled={!isDesktop || busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white px-4 py-2 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw
                aria-hidden="true"
                className={`size-4 ${busyAction === 'update' ? 'animate-spin' : ''}`}
              />
              {busyAction === 'update' ? 'Mengecek...' : 'Cek Pembaruan'}
            </button>

            <button
              type="button"
              data-guide="settings-logs-btn"
              onClick={() => void getDesktopBridge()?.openLogsFolder()}
              disabled={!isDesktop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3.5 py-2 text-sm font-medium text-ink hover:bg-paper disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <FileText aria-hidden="true" className="size-4 text-accent" />
              Buka Folder Log
            </button>

            <button
              type="button"
              onClick={() => {
                const bridge = getDesktopBridge()
                if (bridge) {
                  void bridge.openGithubRepo()
                } else {
                  window.open('https://github.com/4theenth/money-tracker-reimbursment', '_blank', 'noopener,noreferrer')
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3.5 py-2 text-sm font-medium text-ink hover:bg-paper transition-colors cursor-pointer"
            >
              <ExternalLink aria-hidden="true" className="size-4 text-accent" />
              Repositori GitHub
            </button>
          </div>

          {updateResult && (
            <p className="mb-4 rounded-lg bg-paper px-3 py-2 text-xs text-ink">
              {updateResult.message}
            </p>
          )}

          <div className="rounded-lg bg-paper p-3 text-xs text-ink-muted flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-ink">Money Tracker</strong>{' '}
              {appInfo ? `v${appInfo.version}` : '(Mode Web)'}
            </span>
            <span>Data keuangan tetap utuh saat memperbarui ke versi baru</span>
          </div>
        </section>
      </div>
    </div>
  )
}
