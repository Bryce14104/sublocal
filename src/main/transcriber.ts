import { extractAudio } from './ffmpeg'
import { cacheDir, getModelDef } from './models'
import { applyVocabulary, parseVocabulary } from '@shared/vocabulary'
import type {
  TranscribeOptions,
  TranscriptSegment,
  TranscriptResult,
  TranscribeProgress,
  TranscriptWord
} from '@shared/types'

/**
 * Local speech-to-text via transformers.js (ONNX Whisper).
 *
 * Everything runs on the user's machine. The only network access is the one-time
 * model download, cached in <userData>/models.
 */

type ProgressCallback = (p: TranscribeProgress) => void

/**
 * Some models advertise word timestamps but can fail on the 'word' mode. Fall back to
 * segment timestamps rather than failing the whole transcription.
 */
async function runWithFallback(
  transcriber: any,
  pcm: Float32Array,
  callOptions: Record<string, unknown>,
  timestamped: boolean,
  onProgress: ProgressCallback
): Promise<any> {
  try {
    const out = await transcriber(pcm, callOptions)
    return Object.assign(out, { __wordMode: timestamped && callOptions.return_timestamps === 'word' })
  } catch (err) {
    if (timestamped && callOptions.return_timestamps === 'word') {
      onProgress({ stage: 'transcribe', message: 'Word timings unavailable — using segment timings…', progress: 0 })
      const out = await transcriber(pcm, { ...callOptions, return_timestamps: true })
      return Object.assign(out, { __wordMode: false })
    }
    throw err
  }
}

let cache: { modelId: string; instance: unknown } | null = null

async function createPipeline(modelId: string, onProgress: ProgressCallback): Promise<any> {
  const { pipeline, env } = await import('@huggingface/transformers')
  env.cacheDir = cacheDir()
  env.allowLocalModels = false
  env.useBrowserCache = false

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

  try {
    return await pipeline('automatic-speech-recognition', modelId, { dtype: 'q8', progress_callback })
  } catch {
    onProgress({ stage: 'model', message: 'Quantized weights unavailable, using default…' })
    return await pipeline('automatic-speech-recognition', modelId, { progress_callback })
  }
}

async function getTranscriber(modelKey: string, onProgress: ProgressCallback): Promise<any> {
  const def = getModelDef(modelKey)
  if (cache && cache.modelId === def.id) return cache.instance
  onProgress({ stage: 'model', message: `Loading ${def.label}…` })
  const instance = await createPipeline(def.id, onProgress)
  cache = { modelId: def.id, instance }
  return instance
}

/**
 * Drop the in-memory pipeline. Called after a model is (re-)downloaded or deleted so
 * the next transcription loads the new files rather than a stale/corrupt instance.
 */
export function resetTranscriberCache(): void {
  cache = null
}

/** Group word-level timestamps into readable caption segments. */
function groupWords(words: TranscriptWord[]): TranscriptSegment[] {
  const segments: TranscriptSegment[] = []
  let current: TranscriptWord[] = []

  const flush = (): void => {
    if (!current.length) return
    const text = current.map((w) => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1').trim()
    segments.push({
      id: segments.length + 1,
      start: current[0].start,
      end: current[current.length - 1].end,
      text,
      words: current.map((w) => ({ ...w }))
    })
    current = []
  }

  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    current.push(w)
    const next = words[i + 1]
    const dur = w.end - current[0].start
    const gap = next ? next.start - w.end : 0
    const endsSentence = /[.!?]$/.test(w.text.trim())
    if (endsSentence || current.length >= 12 || dur >= 7 || gap > 1.2) flush()
  }
  flush()
  return segments
}

export async function transcribeFile(
  inputPath: string,
  options: TranscribeOptions,
  onProgress: ProgressCallback
): Promise<TranscriptResult> {
  const def = getModelDef(options.model)

  onProgress({ stage: 'extract', message: 'Extracting audio…', progress: 0 })
  const { pcm, duration } = await extractAudio(inputPath, (fraction) =>
    onProgress({ stage: 'extract', message: 'Extracting audio…', progress: Math.round(fraction * 100) })
  )

  const transcriber = await getTranscriber(options.model, onProgress)

  onProgress({ stage: 'transcribe', message: 'Transcribing…', progress: 0 })

  const callOptions: Record<string, unknown> = {
    return_timestamps: def.timestamped ? 'word' : true,
    chunk_length_s: 30,
    stride_length_s: 5
  }

  // English-only models reject `task`/`language`; only multilingual models accept them.
  if (def.multilingual) {
    callOptions.task = options.translate ? 'translate' : 'transcribe'
    if (options.language && options.language !== 'auto') {
      callOptions.language = options.language
    }
  }

  // Custom vocabulary / prompting via decoder prompt ids (canonical terms only).
  const vocab = (options.vocabulary ?? '').trim()
  if (vocab) {
    try {
      const prompt = parseVocabulary(vocab)
        .map((r) => r.canonical)
        .join(', ')
      const ids = transcriber.tokenizer.encode(prompt).slice(0, 224)
      if (ids.length) callOptions.prompt_ids = ids
    } catch {
      /* prompting is best-effort */
    }
  }

  const output = await runWithFallback(transcriber, pcm, callOptions, def.timestamped, onProgress)
  const rawChunks: Array<{ text: string; timestamp: [number, number | null] }> = output?.chunks ?? []

  let segments: TranscriptSegment[]
  let wordLevel = false

  if (def.timestamped && output.__wordMode && rawChunks.length) {
    const words: TranscriptWord[] = rawChunks
      .map((c) => ({
        text: (c.text ?? '').trim(),
        start: c.timestamp?.[0] ?? 0,
        end: c.timestamp?.[1] ?? (c.timestamp?.[0] ?? 0) + 0.2
      }))
      .filter((w) => w.text.length > 0)
    segments = groupWords(words)
    wordLevel = segments.some((s) => (s.words?.length ?? 0) > 0)
  } else {
    segments = rawChunks
      .map((chunk, i) => {
        const start = chunk.timestamp?.[0] ?? 0
        const end = chunk.timestamp?.[1] ?? start + 2
        return { id: i + 1, start, end, text: (chunk.text ?? '').trim() }
      })
      .filter((s) => s.text.length > 0)
  }

  onProgress({ stage: 'done', message: 'Finished', progress: 100 })

  // Canonicalize names/brands after transcription so vocabulary terms are exact.
  const corrected = applyVocabulary(segments, vocab)

  return {
    text: (output?.text ?? '').trim(),
    segments: corrected.segments,
    duration: duration || (segments.length ? segments[segments.length - 1].end : 0),
    language: options.language ?? 'auto',
    model: options.model,
    wordLevel,
    corrections: corrected.corrections
  }
}
