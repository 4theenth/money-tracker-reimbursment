import { contextBridge } from 'electron'

contextBridge.exposeInMainWorld('moneyTrackerDesktop', {
  isDesktop: true,
})
