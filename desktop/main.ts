import * as crypto from 'crypto'
import * as fs from 'fs'
import * as path from 'path'
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  session,
  shell,
  type MenuItemConstructorOptions,
} from 'electron'
import { startStandaloneServer, type RunningStandaloneServer } from './server'
import { checkForUpdates, GITHUB_REPO_URL } from './updater'
import {
  applyBackupRestore,
  createLiveBackupZip,
  createPreRestoreBackup,
  formatDateStamp,
  runDailyAutoBackup,
  validateAndInspectBackupZip,
} from './backup'

app.setName('Money Tracker')

let mainWindow: BrowserWindow | null = null
let runningServer: RunningStandaloneServer | null = null
let isQuitting = false
let isRestoring = false
const desktopToken = crypto.randomBytes(32).toString('hex')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

function getThemeColors() {
  const dark = nativeTheme.shouldUseDarkColors
  return {
    bg: dark ? '#0b1115' : '#f4f6f3',
    fg: dark ? '#e6ecea' : '#1b2a33',
    muted: dark ? '#a3b1b8' : '#55656e',
    accent: dark ? '#8fbcd8' : '#2b6385',
  }
}

function buildSplashDataUrl(subtitle = 'Menyiapkan aplikasi dan database lokal...'): string {
  const { bg, fg, muted, accent } = getThemeColors()
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Money Tracker</title>
<style>
  html, body { height: 100%; margin: 0; background: ${bg}; color: ${fg}; font-family: "Segoe UI", system-ui, sans-serif; display: flex; align-items: center; justify-content: center; }
  .box { text-align: center; }
  .spinner { width: 34px; height: 34px; border: 3px solid rgba(128,128,128,0.25); border-top-color: ${accent}; border-radius: 50%; margin: 0 auto 16px; animation: spin 0.8s linear infinite; }
  h1 { margin: 0 0 6px; font-size: 20px; font-weight: 600; }
  p { margin: 0; font-size: 13px; color: ${muted}; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
  <div class="box">
    <div class="spinner"></div>
    <h1>Money Tracker</h1>
    <p>${subtitle}</p>
  </div>
</body>
</html>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}

function resolveWindowIconPath(): string | undefined {
  const candidates = [
    path.join(app.getAppPath(), 'desktop', 'assets', 'icon.ico'),
    path.join(app.getAppPath(), 'desktop', 'assets', 'icon.png'),
    path.join(__dirname, '..', 'desktop', 'assets', 'icon.ico'),
    path.join(__dirname, '..', 'desktop', 'assets', 'icon.png'),
  ]
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }
  return undefined
}

function isAllowedAppUrl(targetUrl: string): boolean {
  if (!runningServer) return false
  try {
    const parsed = new URL(targetUrl)
    const serverOrigin = new URL(runningServer.url).origin
    return parsed.origin === serverOrigin
  } catch {
    return false
  }
}

function openExternalIfSafe(targetUrl: string): void {
  try {
    const parsed = new URL(targetUrl)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      void shell.openExternal(targetUrl)
    }
  } catch {
    // Ignore malformed URLs
  }
}

async function installDesktopSessionCookie(serverUrl: string): Promise<void> {
  await session.defaultSession.cookies.set({
    url: serverUrl,
    name: 'mt_desktop_token',
    value: desktopToken,
    httpOnly: true,
    sameSite: 'lax',
  })
}

async function handleManualBackup(userDataDir: string): Promise<void> {
  if (!runningServer || !mainWindow || isRestoring) return

  const defaultName = `money-tracker-backup-${formatDateStamp()}.zip`
  const saveResult = await dialog.showSaveDialog(mainWindow, {
    title: 'Cadangkan Data Money Tracker',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: [{ name: 'Arsip Cadangan ZIP', extensions: ['zip'] }],
  })

  if (saveResult.canceled || !saveResult.filePath) {
    return
  }

  try {
    await createLiveBackupZip({
      userDataDir,
      serverUrl: runningServer.url,
      desktopToken,
      appVersion: app.getVersion(),
      outputZipPath: saveResult.filePath,
    })

    await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Cadangan Berhasil Dibuat',
      message: 'Data keuangan dan foto struk berhasil dicadangkan.',
      detail: `Lokasi file:\n${saveResult.filePath}`,
      buttons: ['OK'],
    })
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Gagal Mencadangkan Data',
      message: 'Terjadi kesalahan saat membuat file cadangan.',
      detail: msg,
      buttons: ['OK'],
    })
  }
}

async function handleRestoreBackup(userDataDir: string, logsDir: string): Promise<void> {
  if (!runningServer || !mainWindow || isRestoring) return

  const openResult = await dialog.showOpenDialog(mainWindow, {
    title: 'Pulihkan Data atau Impor dari Versi Web',
    properties: ['openFile'],
    filters: [{ name: 'Arsip Cadangan ZIP', extensions: ['zip'] }],
  })

  if (openResult.canceled || openResult.filePaths.length === 0) {
    return
  }

  const chosenZipPath = openResult.filePaths[0]
  let parsedBackup
  try {
    const zipBuffer = fs.readFileSync(chosenZipPath)
    parsedBackup = validateAndInspectBackupZip(zipBuffer)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'File Cadangan Tidak Valid',
      message: 'File yang dipilih tidak dapat dipulihkan.',
      detail: msg,
      buttons: ['OK'],
    })
    return
  }

  const sourceLabel =
    parsedBackup.sourceType === 'desktop'
      ? 'Cadangan Money Tracker Desktop'
      : 'Impor Data Money Tracker Versi Web'

  const confirmResult = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    title: 'Konfirmasi Pemulihan Data',
    message: 'Data keuangan saat ini akan diganti dengan isi file cadangan.',
    detail: [
      `Sumber arsip: ${sourceLabel}`,
      `Jumlah berkas struk/logo di arsip: ${parsedBackup.uploadFiles.length} file`,
      '',
      'Cadangan otomatis dari data sekarang akan disimpan terlebih dahulu di folder backups sebelum pemulihan dijalankan.',
    ].join('\n'),
    buttons: ['Pulihkan Sekarang', 'Batal'],
    defaultId: 1,
    cancelId: 1,
  })

  if (confirmResult.response !== 0) {
    return
  }

  isRestoring = true
  try {
    // 1. Save safety backup of current data before stopping server
    await createPreRestoreBackup({
      userDataDir,
      serverUrl: runningServer.url,
      desktopToken,
      appVersion: app.getVersion(),
    })

    // 2. Show loading screen while swapping database and restarting server
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(buildSplashDataUrl('Memulihkan data dan memulai ulang server lokal...'))
    }

    // 3. Stop running server cleanly
    const previousServer = runningServer
    runningServer = null
    await previousServer.stop()

    // 4. Replace database and uploads folder
    applyBackupRestore({ userDataDir, parsedBackup })

    // 5. Start fresh standalone server (auto-migrates older schemas automatically)
    runningServer = await startStandaloneServer({
      userDataDir,
      logsDir,
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      resourcesPath: process.resourcesPath,
      desktopToken,
    })

    await installDesktopSessionCookie(runningServer.url)

    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(runningServer.url)
      await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Pemulihan Berhasil',
        message: 'Data keuangan dan foto struk berhasil dipulihkan.',
        buttons: ['OK'],
      })
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    dialog.showErrorBox(
      'Gagal Memulihkan Data',
      `Terjadi kesalahan saat memulihkan data.\n\n${msg}\n\nCadangan sebelum pemulihan tersimpan di:\n${path.join(userDataDir, 'backups')}`
    )
    // Attempt to restart server so the user isn't left stranded
    if (!runningServer) {
      try {
        runningServer = await startStandaloneServer({
          userDataDir,
          logsDir,
          isPackaged: app.isPackaged,
          appPath: app.getAppPath(),
          resourcesPath: process.resourcesPath,
          desktopToken,
        })
        await installDesktopSessionCookie(runningServer.url)
        if (mainWindow && !mainWindow.isDestroyed()) {
          await mainWindow.loadURL(runningServer.url)
        }
      } catch {
        app.quit()
      }
    }
  } finally {
    isRestoring = false
  }
}

function setupAppMenu(userDataDir: string, logsDir: string): void {
  const viewSubmenu: MenuItemConstructorOptions[] = [
    { label: 'Muat Ulang', role: 'reload' },
    { type: 'separator' },
    { label: 'Perbesar', role: 'zoomIn' },
    { label: 'Perkecil', role: 'zoomOut' },
    { label: 'Ukuran Normal', role: 'resetZoom' },
  ]

  if (!app.isPackaged) {
    viewSubmenu.push({ type: 'separator' }, { label: 'Developer Tools', role: 'toggleDevTools' })
  }

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Berkas',
      submenu: [
        {
          label: 'Cadangkan Data...',
          click: () => {
            void handleManualBackup(userDataDir)
          },
        },
        {
          label: 'Pulihkan Data / Impor Web...',
          click: () => {
            void handleRestoreBackup(userDataDir, logsDir)
          },
        },
        { type: 'separator' },
        {
          label: 'Buka Folder Data',
          click: () => {
            void shell.openPath(userDataDir)
          },
        },
        {
          label: 'Buka Folder Cadangan',
          click: () => {
            const backupsDir = path.join(userDataDir, 'backups')
            fs.mkdirSync(backupsDir, { recursive: true })
            void shell.openPath(backupsDir)
          },
        },
        { type: 'separator' },
        { label: 'Keluar', role: 'quit' },
      ],
    },
    {
      label: 'Tampilan',
      submenu: viewSubmenu,
    },
    {
      label: 'Bantuan',
      submenu: [
        {
          label: 'Cek Pembaruan...',
          click: () => {
            void checkForUpdates({ manual: true, parentWindow: mainWindow })
          },
        },
        {
          label: 'Buka Folder Log',
          click: () => {
            void shell.openPath(logsDir)
          },
        },
        { type: 'separator' },
        {
          label: 'Tentang Money Tracker',
          click: () => {
            if (!mainWindow) return
            void dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Tentang Money Tracker',
              message: `Money Tracker v${app.getVersion()}`,
              detail: [
                'Aplikasi desktop lokal untuk keuangan pribadi dan reimbursement kantor.',
                '',
                `Folder data: ${userDataDir}`,
                `Repositori: ${GITHUB_REPO_URL}`,
              ].join('\n'),
              buttons: ['Buka GitHub', 'Tutup'],
              defaultId: 1,
            }).then((res) => {
              if (res.response === 0) void shell.openExternal(GITHUB_REPO_URL)
            })
          },
        },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function setupDownloadHandler(): void {
  session.defaultSession.on('will-download', (_event, item) => {
    const suggestedName = item.getFilename() || 'money-tracker-export'
    item.setSaveDialogOptions({
      title: 'Simpan Berkas',
      defaultPath: path.join(app.getPath('downloads'), suggestedName),
    })
  })
}

function createMainWindow(): BrowserWindow {
  const { bg } = getThemeColors()
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'Money Tracker',
    backgroundColor: bg,
    icon: resolveWindowIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => {
    win.show()
  })

  // Block navigation outside the local app server and redirect external links to OS browser
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl.startsWith('data:text/html')) return
    if (!isAllowedAppUrl(targetUrl)) {
      event.preventDefault()
      openExternalIfSafe(targetUrl)
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAppUrl(url)) {
      return { action: 'allow' }
    }
    openExternalIfSafe(url)
    return { action: 'deny' }
  })

  win.on('closed', () => {
    mainWindow = null
  })

  return win
}

app.on('second-instance', () => {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }
  mainWindow.focus()
})

app.on('before-quit', (event) => {
  if (isQuitting || !runningServer) return
  event.preventDefault()
  isQuitting = true
  const srv = runningServer
  runningServer = null
  void srv.stop().finally(() => {
    app.quit()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

async function bootstrap(): Promise<void> {
  if (!gotLock) return

  const userDataDir = app.getPath('userData')
  const logsDir = path.join(userDataDir, 'logs')

  setupAppMenu(userDataDir, logsDir)
  setupDownloadHandler()

  mainWindow = createMainWindow()
  await mainWindow.loadURL(buildSplashDataUrl())

  try {
    runningServer = await startStandaloneServer({
      userDataDir,
      logsDir,
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      resourcesPath: process.resourcesPath,
      desktopToken,
    })

    await installDesktopSessionCookie(runningServer.url)

    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(runningServer.url)
    }

    // Non-blocking daily automatic backup 3 seconds after launch
    setTimeout(() => {
      if (runningServer && !isRestoring) {
        void runDailyAutoBackup({
          userDataDir,
          serverUrl: runningServer.url,
          desktopToken,
          appVersion: app.getVersion(),
        }).catch((err) => {
          console.error('Daily auto-backup failed:', err)
        })
      }
    }, 3000)

    // Non-blocking background update check 6 seconds after launch
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        void checkForUpdates({ manual: false, parentWindow: mainWindow })
      }
    }, 6000)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    dialog.showErrorBox(
      'Gagal Menjalankan Money Tracker',
      `Server lokal tidak berhasil dimulai.\n\n${message}\n\nLihat file log lengkap di:\n${logsDir}`
    )
    app.quit()
  }
}

void app.whenReady().then(bootstrap)
