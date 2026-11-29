import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  Api,
  TranscribeOptions,
  TranscribeProgress,
  SaveRequest,
  BurnInRequest,
  BurnInProgress,
  ModelDownloadProgress,
  BatchRequest,
  BatchItemProgress
} from '@shared/types'

const api: Api = {
  openMedia: () => ipcRenderer.invoke('dialog:openMedia'),
  openMediaMulti: () => ipcRenderer.invoke('dialog:openMediaMulti'),
  scanMedia: (dir: string) => ipcRenderer.invoke('fs:scanMedia', dir),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  models: () => ipcRenderer.invoke('models:list'),
  downloadModel: (key: string) => ipcRenderer.invoke('models:download', key),
  deleteModel: (key: string) => ipcRenderer.invoke('models:delete', key),
  onModelProgress: (cb: (p: ModelDownloadProgress) => void) => {
    const listener = (_e: unknown, p: ModelDownloadProgress): void => cb(p)
    ipcRenderer.on('model:progress', listener)
    return () => ipcRenderer.removeListener('model:progress', listener)
  },
  transcribe: (options: TranscribeOptions & { path: string }) => ipcRenderer.invoke('transcribe', options),
  onTranscribeProgress: (cb: (p: TranscribeProgress) => void) => {
    const listener = (_e: unknown, p: TranscribeProgress): void => cb(p)
    ipcRenderer.on('transcribe:progress', listener)
    return () => ipcRenderer.removeListener('transcribe:progress', listener)
  },
  saveFile: (req: SaveRequest) => ipcRenderer.invoke('export:save', req),
  pickDirectory: (title: string) => ipcRenderer.invoke('dialog:pickDirectory', title),
  burnIn: (req: BurnInRequest) => ipcRenderer.invoke('burnin', req),
  onBurnProgress: (cb: (p: BurnInProgress) => void) => {
    const listener = (_e: unknown, p: BurnInProgress): void => cb(p)
    ipcRenderer.on('burn:progress', listener)
    return () => ipcRenderer.removeListener('burn:progress', listener)
  },
  runBatch: (req: BatchRequest) => ipcRenderer.invoke('batch:run', req),
  cancelBatch: () => ipcRenderer.invoke('batch:cancel'),
  onBatchProgress: (cb: (p: BatchItemProgress) => void) => {
    const listener = (_e: unknown, p: BatchItemProgress): void => cb(p)
    ipcRenderer.on('batch:progress', listener)
    return () => ipcRenderer.removeListener('batch:progress', listener)
  },
  revealInFolder: (path: string) => ipcRenderer.invoke('shell:reveal', path),
  licenseState: () => ipcRenderer.invoke('license:state'),
  licenseConfig: () => ipcRenderer.invoke('license:config'),
  activateLicense: (key: string) => ipcRenderer.invoke('license:activate', key),
  deactivateLicense: () => ipcRenderer.invoke('license:deactivate'),
  refreshLicense: () => ipcRenderer.invoke('license:refresh'),
  openCheckout: (plan?: 'monthly' | 'lifetime') => ipcRenderer.invoke('license:checkout', plan)
}

contextBridge.exposeInMainWorld('api', api)
