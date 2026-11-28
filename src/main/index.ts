import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import { transcribeFile, MODELS } from './transcriber'
import { burnInSubtitles } from './ffmpeg'
import type {
  TranscribeOptions,
  SaveRequest,
  BurnInRequest,
  OpenedMedia,
  BurnInProgress,
  TranscribeProgress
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

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 620,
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
      filters: [
        { name: 'Media', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'] },
        { name: 'All files', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const p = result.filePaths[0]
    return {
      path: p,
      url: `media://local/?p=${encodeURIComponent(p)}`,
      name: p.split(/[\\/]/).pop() ?? p
    }
  })

  ipcMain.handle('models:list', async () =>
    Object.entries(MODELS).map(([key, m]) => ({
      key,
      label: m.label,
      sizeMB: m.sizeMB,
      multilingual: m.multilingual
    }))
  )

  ipcMain.handle('transcribe', async (event, options: TranscribeOptions & { path: string }) => {
    const send = (p: TranscribeProgress): void => {
      if (!event.sender.isDestroyed()) event.sender.send('transcribe:progress', p)
    }
    return transcribeFile(options.path, options, send)
  })

  ipcMain.handle('export:save', async (_event, req: SaveRequest): Promise<string | null> => {
    const result = await dialog.showSaveDialog({
      title: 'Save subtitles',
      defaultPath: req.defaultName,
      filters: [{ name: req.extension.toUpperCase(), extensions: [req.extension] }]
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
      srt: req.srt,
      outputPath: result.filePath,
      ...req.style,
      onProgress: (fraction) => send({ progress: Math.round(fraction * 100), message: 'Rendering…' })
    })
    return result.filePath
  })

  ipcMain.handle('shell:reveal', async (_event, p: string) => {
    shell.showItemInFolder(p)
  })
}

app.whenReady().then(() => {
  protocol.handle('media', (request) => {
    const url = new URL(request.url)
    const p = decodeURIComponent(url.searchParams.get('p') ?? '')
    if (!p) return new Response('Not found', { status: 404 })
    // Forward the incoming headers so Range requests work (needed for video seeking).
    return net.fetch(pathToFileURL(p).toString(), { headers: request.headers })
  })

  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
