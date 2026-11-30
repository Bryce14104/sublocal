/**
 * Transcription worker.
 *
 * Runs a whole transcription (ffmpeg audio extraction + ONNX inference) in a separate
 * Electron utility process. onnxruntime is native code: if it ever aborts — a bad
 * model, an allocation failure — it kills *this* process only. The app stays up and
 * reports a clean error instead of vanishing.
 *
 * The worker stays alive between requests so the loaded model is reused; the parent
 * passes the model cache directory via SUBLOCAL_MODELS_DIR (there is no `app` here).
 */
import { transcribeFile } from './transcriber'
import type { TranscribeOptions, TranscribeProgress } from '@shared/types'

interface ParentPort {
  on(event: 'message', listener: (e: { data: unknown }) => void): void
  postMessage(message: unknown): void
}

const port = (process as unknown as { parentPort: ParentPort }).parentPort

port.on('message', (e) => {
  const msg = e.data as { type?: string; inputPath?: string; options?: TranscribeOptions }
  if (msg?.type !== 'transcribe' || !msg.inputPath || !msg.options) return
  void (async () => {
    try {
      const result = await transcribeFile(msg.inputPath!, msg.options!, (p: TranscribeProgress) =>
        port.postMessage({ type: 'progress', p })
      )
      port.postMessage({ type: 'result', result })
    } catch (err) {
      port.postMessage({ type: 'error', message: (err as Error)?.message ?? String(err) })
    }
  })()
})

// Tell the parent we're listening (it waits for this before sending work).
port.postMessage({ type: 'ready' })
