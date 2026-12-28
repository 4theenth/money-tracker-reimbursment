import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('moneyTrackerDesktop', {
  isDesktop: true,
  getAppInfo: () => ipcRenderer.invoke('desktop:get-app-info'),
  backupData: () => ipcRenderer.invoke('desktop:backup-data'),
  restoreData: () => ipcRenderer.invoke('desktop:restore-data'),
  openDataFolder: () => ipcRenderer.invoke('desktop:open-data-folder'),
  openBackupsFolder: () => ipcRenderer.invoke('desktop:open-backups-folder'),
  openLogsFolder: () => ipcRenderer.invoke('desktop:open-logs-folder'),
  openGithubRepo: () => ipcRenderer.invoke('desktop:open-github-repo'),
  reloadWindow: () => ipcRenderer.invoke('desktop:reload-window'),
  zoomIn: () => ipcRenderer.invoke('desktop:zoom-in'),
  zoomOut: () => ipcRenderer.invoke('desktop:zoom-out'),
  zoomReset: () => ipcRenderer.invoke('desktop:zoom-reset'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-updates'),
})
