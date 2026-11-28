import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  Api,
  TranscribeOptions,
  TranscribeProgress,
  SaveRequest,
  BurnInRequest,
  BurnInProgress
} from '@shared/types'

const api: Api = {
  openMedia: () => ipcRenderer.invoke('dialog:openMedia'),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  models: () => ipcRenderer.invoke('models:list'),
  transcribe: (options: TranscribeOptions & { path: string }) => ipcRenderer.invoke('transcribe', options),
  onTranscribeProgress: (cb: (p: TranscribeProgress) => void) => {
    const listener = (_e: unknown, p: TranscribeProgress): void => cb(p)
    ipcRenderer.on('transcribe:progress', listener)
    return () => ipcRenderer.removeListener('transcribe:progress', listener)
  },
  saveSubtitles: (req: SaveRequest) => ipcRenderer.invoke('export:save', req),
  burnIn: (req: BurnInRequest) => ipcRenderer.invoke('burnin', req),
  onBurnProgress: (cb: (p: BurnInProgress) => void) => {
    const listener = (_e: unknown, p: BurnInProgress): void => cb(p)
    ipcRenderer.on('burn:progress', listener)
    return () => ipcRenderer.removeListener('burn:progress', listener)
  },
  revealInFolder: (path: string) => ipcRenderer.invoke('shell:reveal', path)
}

contextBridge.exposeInMainWorld('api', api)
