import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import { transcribeIsolated, stopTranscriptionWorker } from './isolated'
import { resetTranscriberCache } from './transcriber'
import { burnInSubtitles } from './ffmpeg'
import { listModels, downloadModel, deleteModel, getModelDef } from './models'
import { runBatch, cancelBatch } from './batch'
import {
  getState as licenseState,
  activate as licenseActivate,
  deactivate as licenseDeactivate,
  canTranscribe,
  recordUsage,
  getConfig as licenseConfig,
  refresh as licenseRefresh
} from './license'
import type {
  TranscribeOptions,
  SaveRequest,
  BurnInRequest,
  OpenedMedia,
  BurnInProgress,
  TranscribeProgress,
  BatchRequest,
  BatchItemProgress
} from '@shared/types'

// A privileged scheme lets the renderer stream local media (with HTTP range requests
// for seeking) without disabling web security or exposing the whole filesystem.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true }
  }
])

let mainWindow: BrowserWindow | null = null

/**
 * Paths the renderer is allowed to stream over the media:// scheme. Only the file and
 * folder pickers (and drop handling) add to it, so the scheme can't be turned into a
 * general-purpose local file reader by anything that ends up running in the renderer.
 */
const allowedMedia = new Set<string>()

const MEDIA_EXT = new Set([
  'mp4',
  'mov',
  'mkv',
  'webm',
  'avi',
  'm4v',
  'mp3',
  'wav',
  'm4a',
  'aac',
  'flac',
  'ogg',
  'opus'
])

function toMedia(path: string): OpenedMedia {
  allowedMedia.add(path)
  return {
    path,
    url: `media://local/?p=${encodeURIComponent(path)}`,
    name: path.split(/[\\/]/).pop() ?? path
  }
}

const MEDIA_FILTERS = [
  { name: 'Media', extensions: [...MEDIA_EXT] },
  { name: 'All files', extensions: ['*'] }
]

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    backgroundColor: '#0d1017',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 16, y: 18 } : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  ipcMain.handle('dialog:openMedia', async (): Promise<OpenedMedia | null> => {
    const result = await dialog.showOpenDialog({
      title: 'Choose a video or audio file',
      properties: ['openFile'],
      filters: MEDIA_FILTERS
    })
    if (result.canceled || !result.filePaths.length) return null
    return toMedia(result.filePaths[0])
  })

  ipcMain.handle('dialog:openMediaMulti', async (): Promise<OpenedMedia[]> => {
    const result = await dialog.showOpenDialog({
      title: 'Choose files to transcribe',
      properties: ['openFile', 'multiSelections'],
      filters: MEDIA_FILTERS
    })
    if (result.canceled) return []
    return result.filePaths.map(toMedia)
  })

  ipcMain.handle('fs:scanMedia', async (_e, dir: string): Promise<OpenedMedia[]> => {
    const { readdir, stat } = await import('node:fs/promises')

    // A single dropped file arrives here too; register it directly so its media://
    // URL is allowed to stream (see allowedMedia above).
    try {
      if ((await stat(dir)).isFile()) return [toMedia(dir)]
    } catch {
      /* not a file — fall through to the directory walk */
    }

    const found: string[] = []
    const walk = async (d: string, depth: number): Promise<void> => {
      if (depth > 2 || found.length > 2000) return
      let entries
      try {
        entries = await readdir(d, { withFileTypes: true })
      } catch {
        return
      }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue
        const p = join(d, e.name)
        if (e.isDirectory()) await walk(p, depth + 1)
        else if (MEDIA_EXT.has(e.name.split('.').pop()?.toLowerCase() ?? '')) found.push(p)
      }
    }
    await walk(dir, 1)
    found.sort()
    return found.map(toMedia)
  })

  ipcMain.handle('dialog:pickDirectory', async (_e, title: string): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      title: title || 'Choose a folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })

  ipcMain.handle('models:list', async () => listModels())

  ipcMain.handle('models:download', async (event, key: string) => {
    const send = (p: { progress: number; message: string; done?: boolean; error?: string }): void => {
      if (!event.sender.isDestroyed()) event.sender.send('model:progress', { key, ...p })
    }
    try {
      await downloadModel(key, send)
    } catch (err) {
      send({ progress: 0, message: 'Failed', error: (err as Error).message ?? String(err) })
    }
    // Force a fresh load next time — the on-disk files just changed. Both the worker
    // (isolated path) and the in-process cache (fallback path) must be dropped.
    stopTranscriptionWorker()
    resetTranscriberCache()
    return listModels()
  })

  ipcMain.handle('models:delete', async (_e, key: string) => {
    await deleteModel(key)
    stopTranscriptionWorker()
    resetTranscriberCache()
    return listModels()
  })

  ipcMain.handle('transcribe', async (event, options: TranscribeOptions & { path: string }) => {
    const { allowed } = await canTranscribe()
    if (!allowed) throw new Error('TRIAL_EXHAUSTED')

    const send = (p: TranscribeProgress): void => {
      if (!event.sender.isDestroyed()) event.sender.send('transcribe:progress', p)
    }
    const result = await transcribeIsolated(options.path, options, send)
    // Bookkeeping must never turn a successful transcription into a failure.
    try {
      await recordUsage(result.duration / 60)
    } catch (err) {
      console.error('Failed to record trial usage:', err)
    }
    return result
  })

  // ---------------- licence ----------------

  ipcMain.handle('license:state', async () => licenseState())

  ipcMain.handle('license:config', async () => licenseConfig())

  ipcMain.handle('license:activate', async (_e, key: string) => licenseActivate(key))

  ipcMain.handle('license:deactivate', async () => licenseDeactivate())

  ipcMain.handle('license:refresh', async () => licenseRefresh())

  ipcMain.handle('license:checkout', async (_e, plan?: 'monthly' | 'lifetime') => {
    const config = licenseConfig()
    const url = plan === 'monthly' ? config.checkoutUrlMonthly || config.checkoutUrl : config.checkoutUrl
    if (url) await shell.openExternal(url)
    return url
  })

  ipcMain.handle('export:save', async (_event, req: SaveRequest): Promise<string | null> => {
    const result = await dialog.showSaveDialog({
      title: 'Save',
      defaultPath: req.defaultName,
      filters: req.filters ?? [{ name: req.extension.toUpperCase(), extensions: [req.extension] }]
    })
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, req.content, 'utf8')
    return result.filePath
  })

  ipcMain.handle('burnin', async (event, req: BurnInRequest): Promise<string | null> => {
    const result = await dialog.showSaveDialog({
      title: 'Export video with burned-in subtitles',
      defaultPath: req.defaultName,
      filters: [{ name: 'MP4 video', extensions: ['mp4'] }]
    })
    if (result.canceled || !result.filePath) return null

    const send = (p: BurnInProgress): void => {
      if (!event.sender.isDestroyed()) event.sender.send('burn:progress', p)
    }
    send({ progress: 0, message: 'Starting render…' })

    await burnInSubtitles({
      videoPath: req.videoPath,
      captions: req.captions,
      style: req.style,
      includeSpeakers: req.includeSpeakers,
      outputPath: result.filePath,
      onProgress: (fraction) => send({ progress: Math.round(fraction * 100), message: 'Rendering…' })
    })
    return result.filePath
  })

  ipcMain.handle('batch:run', async (event, req: BatchRequest): Promise<void> => {
    const { allowed } = await canTranscribe()
    if (!allowed) throw new Error('TRIAL_EXHAUSTED')

    const send = (item: BatchItemProgress): void => {
      if (!event.sender.isDestroyed()) event.sender.send('batch:progress', item)
    }
    await runBatch(req, send)
  })

  ipcMain.handle('batch:cancel', async () => {
    cancelBatch()
  })

  ipcMain.handle('shell:reveal', async (_event, p: string) => {
    shell.showItemInFolder(p)
  })

  // Expose a couple of registry details the UI needs.
  ipcMain.handle('models:default', async () => getModelDef('base.en').key)
}

app.whenReady().then(() => {
  protocol.handle('media', (request) => {
    const url = new URL(request.url)
    const p = decodeURIComponent(url.searchParams.get('p') ?? '')
    // Only stream paths the user actually opened, so this scheme can't read arbitrary
    // files from disk.
    if (!p || !allowedMedia.has(p)) return new Response('Not found', { status: 404 })
    // Forward the incoming headers so Range requests work (needed for video seeking).
    return net.fetch(pathToFileURL(p).toString(), { headers: request.headers })
  })

  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  stopTranscriptionWorker()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
