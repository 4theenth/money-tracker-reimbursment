export interface DesktopAppInfo {
  version: string
  userDataDir: string
  backupsDir: string
  logsDir: string
  repoUrl: string
  zoomPercent: number
  dbSizeBytes: number | null
  autoBackupCount: number
}

export interface DesktopBackupResult {
  ok: boolean
  canceled?: boolean
  filePath?: string
  error?: string
}

export interface DesktopRestoreResult {
  ok: boolean
  canceled?: boolean
  error?: string
}

export interface DesktopUpdateResult {
  status: 'update-available' | 'up-to-date' | 'no-release' | 'error'
  currentVersion: string
  latestVersion?: string
  downloadUrl?: string
  message: string
}

export interface MoneyTrackerDesktopBridge {
  isDesktop: boolean
  getAppInfo: () => Promise<DesktopAppInfo>
  backupData: () => Promise<DesktopBackupResult>
  restoreData: () => Promise<DesktopRestoreResult>
  openDataFolder: () => Promise<void>
  openBackupsFolder: () => Promise<void>
  openLogsFolder: () => Promise<void>
  openGithubRepo: () => Promise<void>
  reloadWindow: () => Promise<void>
  zoomIn: () => Promise<number>
  zoomOut: () => Promise<number>
  zoomReset: () => Promise<number>
  checkForUpdates: () => Promise<DesktopUpdateResult>
}

export function getDesktopBridge(): MoneyTrackerDesktopBridge | null {
  if (typeof window === 'undefined') return null
  const bridge = (window as unknown as { moneyTrackerDesktop?: MoneyTrackerDesktopBridge }).moneyTrackerDesktop
  return bridge?.isDesktop ? bridge : null
}
