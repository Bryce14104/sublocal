import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { utilityProcess } from 'electron'
import { transcribeFile } from './transcriber'
import { cacheDir } from './models'
import type { TranscribeOptions, TranscriptResult, TranscribeProgress } from '@shared/types'

/**
 * Run transcription in a separate Electron utility process.
 *
 * onnxruntime is native code: a bad model or an allocation failure can abort the
 * process outright (SIGTRAP/SIGSEGV). Doing the work in a worker means that kills the
 * worker, not the app — the user gets a clean error and can switch model or retry.
 *
 * The worker is kept alive between transcriptions so the loaded model is reused, and
 * restarted automatically after any failure. If the worker bundle is missing (which
 * shouldn't happen), we fall back to in-process transcription so nothing breaks.
 */

const WORKER = join(__dirname, 'transcribe-worker.js')

interface WorkerMessage {
  type?: string
  p?: TranscribeProgress
  result?: TranscriptResult
  message?: string
}

interface InFlight {
  inputPath: string
  options: TranscribeOptions
  onProgress: (p: TranscribeProgress) => void
  resolve: (r: TranscriptResult) => void
  reject: (e: Error) => void
}

let worker: Electron.UtilityProcess | null = null
let workerReady = false
let current: InFlight | null = null

function finish(err: Error | null, result?: TranscriptResult): void {
  const c = current
  current = null
  if (!c) return
  if (err) c.reject(err)
  else c.resolve(result as TranscriptResult)
}

function onWorkerMessage(msg: WorkerMessage): void {
  if (msg.type === 'ready') {
    workerReady = true
    if (current && worker) {
      worker.postMessage({ type: 'transcribe', inputPath: current.inputPath, options: current.options })
    }
    return
  }
  if (!current) return
  if (msg.type === 'progress' && msg.p) current.onProgress(msg.p)
  else if (msg.type === 'result' && msg.result) finish(null, msg.result)
  else if (msg.type === 'error') finish(new Error(msg.message ?? 'Transcription failed.'))
}

function onWorkerExit(code: number | undefined): void {
  const crashed = code !== 0
  worker = null
  workerReady = false
  if (!current) return
  finish(
    new Error(
      crashed
        ? 'The speech model crashed the transcription engine. Try a different model, or re-download this one.'
        : 'The transcription engine exited unexpectedly.'
    )
  )
}

function ensureWorker(): Electron.UtilityProcess | null {
  if (worker) return worker
  try {
    const child = utilityProcess.fork(WORKER, [], {
      serviceName: 'sublocal-transcriber',
      env: { ...process.env, SUBLOCAL_MODELS_DIR: cacheDir() } as Record<string, string>,
      stdio: 'pipe'
    })
    workerReady = false
    // Drain stdio: the child must never block on a full pipe. Progress and results come
    // over messages instead.
    child.stdout?.on('data', () => {})
    child.stderr?.on('data', () => {})
    child.on('message', (raw: unknown) => onWorkerMessage(raw as WorkerMessage))
    child.on('exit', (code: number) => onWorkerExit(code))
    worker = child
    return child
  } catch {
    return null
  }
}

export function transcribeIsolated(
  inputPath: string,
  options: TranscribeOptions,
  onProgress: (p: TranscribeProgress) => void
): Promise<TranscriptResult> {
  // Fallbacks keep transcription working even if isolation can't start.
  if (!existsSync(WORKER)) return transcribeFile(inputPath, options, onProgress)
  const child = ensureWorker()
  if (!child) return transcribeFile(inputPath, options, onProgress)

  return new Promise<TranscriptResult>((resolve, reject) => {
    if (current) {
      reject(new Error('A transcription is already running.'))
      return
    }
    current = { inputPath, options, onProgress, resolve, reject }
    if (workerReady) child.postMessage({ type: 'transcribe', inputPath, options })
    // Otherwise the 'ready' handler sends it.
  })
}

/**
 * Stop the worker. Called after a model is (re)downloaded or deleted (so the next
 * transcription reloads the files) and on quit.
 */
export function stopTranscriptionWorker(): void {
  const c = current
  current = null
  if (c) c.reject(new Error('Transcription stopped.'))
  worker?.kill()
  worker = null
  workerReady = false
}
