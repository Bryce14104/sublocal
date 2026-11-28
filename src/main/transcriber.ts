import { app } from 'electron'
import { join } from 'node:path'
import { extractAudio } from './ffmpeg'
import type { TranscribeOptions, TranscriptSegment, TranscriptResult, TranscribeProgress } from '@shared/types'

/**
 * Local speech-to-text via transformers.js (ONNX Whisper).
 *
 * Everything runs on the user's machine. The only network access is the one-time
 * download of the model weights from the Hugging Face Hub, cached in userData/models.
 */

export const MODELS: Record<string, { id: string; label: string; sizeMB: number; multilingual: boolean }> = {
  'tiny.en': { id: 'Xenova/whisper-tiny.en', label: 'Tiny (English) — fastest', sizeMB: 42, multilingual: false },
  'base.en': { id: 'Xenova/whisper-base.en', label: 'Base (English) — balanced', sizeMB: 78, multilingual: false },
  'small.en': { id: 'Xenova/whisper-small.en', label: 'Small (English) — accurate', sizeMB: 250, multilingual: false },
  tiny: { id: 'Xenova/whisper-tiny', label: 'Tiny (multilingual) — fastest', sizeMB: 42, multilingual: true },
  base: { id: 'Xenova/whisper-base', label: 'Base (multilingual) — balanced', sizeMB: 78, multilingual: true },
  small: { id: 'Xenova/whisper-small', label: 'Small (multilingual) — accurate', sizeMB: 250, multilingual: true }
}

export const DEFAULT_MODEL = 'base.en'

type ProgressCallback = (p: TranscribeProgress) => void

let cache: { modelId: string; instance: unknown } | null = null

async function getTranscriber(modelKey: string, onProgress: ProgressCallback): Promise<any> {
  const { env } = await import('@huggingface/transformers')

  // Keep models on disk under the app's userData so they survive app updates.
  env.cacheDir = join(app.getPath('userData'), 'models')
  env.allowLocalModels = false
  env.useBrowserCache = false

  const entry = MODELS[modelKey] ?? MODELS[DEFAULT_MODEL]
  if (cache && cache.modelId === entry.id) return cache.instance

  onProgress({ stage: 'model', message: `Preparing model ${entry.id}…` })

  const instance = await createPipeline(entry.id, onProgress)

  cache = { modelId: entry.id, instance }
  return instance
}

async function createPipeline(modelId: string, onProgress: ProgressCallback): Promise<any> {
  const { pipeline } = await import('@huggingface/transformers')
  const progress_callback = (data: any): void => {
    if (data?.status === 'progress' && typeof data.progress === 'number') {
      onProgress({
        stage: 'download',
        progress: Math.round(data.progress),
        message: `Downloading ${data.file ?? 'model'}…`
      })
    } else if (data?.status === 'ready') {
      onProgress({ stage: 'model', message: 'Model ready' })
    }
  }

  // Prefer 8-bit quantized weights (smaller download, faster on CPU).
  // Some model repos don't ship q8 variants, so fall back to the library default.
  try {
    return await pipeline('automatic-speech-recognition', modelId, { dtype: 'q8', progress_callback })
  } catch (err) {
    onProgress({ stage: 'model', message: 'Quantized weights unavailable, using default…' })
    return await pipeline('automatic-speech-recognition', modelId, { progress_callback })
  }
}

export async function transcribeFile(
  inputPath: string,
  options: TranscribeOptions,
  onProgress: ProgressCallback
): Promise<TranscriptResult> {
  onProgress({ stage: 'extract', message: 'Extracting audio…', progress: 0 })
  const { pcm, duration } = await extractAudio(inputPath, (fraction) =>
    onProgress({ stage: 'extract', message: 'Extracting audio…', progress: Math.round(fraction * 100) })
  )

  const transcriber = await getTranscriber(options.model, onProgress)

  onProgress({ stage: 'transcribe', message: 'Transcribing…', progress: 0 })

  const entry = MODELS[options.model] ?? MODELS[DEFAULT_MODEL]

  // English-only models (whisper-*-.en) reject `task`/`language` — only multilingual
  // models accept them. See transformers.js v4 ASR pipeline validation.
  const callOptions: Record<string, unknown> = {
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5
  }
  if (entry.multilingual) {
    callOptions.task = 'transcribe'
    if (options.language && options.language !== 'auto') {
      callOptions.language = options.language
    }
  }

  const output = await transcriber(pcm, callOptions)

  const rawChunks: Array<{ text: string; timestamp: [number, number | null] }> = output?.chunks ?? []
  const segments: TranscriptSegment[] = rawChunks
    .map((chunk, i) => {
      const start = chunk.timestamp?.[0] ?? 0
      const end = chunk.timestamp?.[1] ?? start + 2
      return {
        id: i + 1,
        start,
        end,
        text: (chunk.text ?? '').trim()
      }
    })
    .filter((s) => s.text.length > 0)

  onProgress({ stage: 'done', message: 'Finished', progress: 100 })

  return {
    text: (output?.text ?? '').trim(),
    segments,
    duration: duration || (segments.length ? segments[segments.length - 1].end : 0),
    language: options.language ?? 'auto',
    model: options.model
  }
}
