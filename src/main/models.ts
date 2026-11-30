import { existsSync } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { dirname, join } from 'node:path'
import type { ModelInfo, ModelDownloadProgress } from '@shared/types'

/**
 * Model registry + on-disk cache management.
 *
 * Models are stored under <userData>/models/<org>/<name>/ which is exactly the layout
 * transformers.js expects, so a model downloaded here is immediately usable by the
 * pipeline (and vice-versa). Downloads talk to the Hugging Face Hub directly so we can
 * show real per-file progress without loading the model into memory.
 */

interface ModelDef {
  key: string
  id: string
  label: string
  tier: string
  sizeMB: number
  multilingual: boolean
  timestamped: boolean
  note?: string
}

export const MODEL_DEFS: ModelDef[] = [
  {
    key: 'tiny.en',
    id: 'Xenova/whisper-tiny.en',
    label: 'Tiny — English',
    tier: 'Fastest',
    sizeMB: 40,
    multilingual: false,
    timestamped: false,
    note: 'Quick drafts, great for slow machines'
  },
  {
    key: 'base.en',
    id: 'Xenova/whisper-base.en',
    label: 'Base — English',
    tier: 'Balanced',
    sizeMB: 77,
    multilingual: false,
    timestamped: false,
    note: 'Recommended default'
  },
  // NOTE: the 260 MB "small" tier (Xenova/whisper-small[.en]) was intentionally removed.
  // onnxruntime aborts (SIGTRAP inside BFCArena::Extend, during a Softmax allocation)
  // while running that model on some Macs, which crashed the whole app. Tiny, Base and
  // the Large-v3 Turbo model are unaffected.
  {
    key: 'tiny',
    id: 'Xenova/whisper-tiny',
    label: 'Tiny — Multilingual',
    tier: 'Fastest',
    sizeMB: 40,
    multilingual: true,
    timestamped: false,
    note: '90+ languages'
  },
  {
    key: 'base',
    id: 'Xenova/whisper-base',
    label: 'Base — Multilingual',
    tier: 'Balanced',
    sizeMB: 77,
    multilingual: true,
    timestamped: false,
    note: '90+ languages'
  },
  {
    key: 'turbo',
    id: 'onnx-community/whisper-large-v3-turbo_timestamped',
    label: 'Large-v3 Turbo — Multilingual',
    tier: 'Studio',
    sizeMB: 1035,
    multilingual: true,
    timestamped: true,
    note: 'Best accuracy + word-level timestamps'
  }
]

export const DEFAULT_MODEL_KEY = 'base.en'

export function getModelDef(key: string): ModelDef {
  return MODEL_DEFS.find((m) => m.key === key) ?? MODEL_DEFS.find((m) => m.key === DEFAULT_MODEL_KEY)!
}

export function cacheDir(): string {
  // SUBLOCAL_MODELS_DIR makes the cache location overridable: portable installs, tests,
  // and the transcription worker, which runs without the main-process `app`.
  const override = process.env.SUBLOCAL_MODELS_DIR
  if (override) return override
  // Loaded lazily so this module can also be required inside a utility process.
  const { app } = require('electron') as typeof import('electron')
  return join(app.getPath('userData'), 'models')
}

function modelDir(id: string): string {
  return join(cacheDir(), ...id.split('/'))
}

const REQUIRED_ONNX = ['onnx/encoder_model_quantized.onnx']
const DECODER_CANDIDATES = ['onnx/decoder_model_merged_quantized.onnx', 'onnx/decoder_model_quantized.onnx']

const CONFIG_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json'
]

export function isCached(id: string): boolean {
  const dir = modelDir(id)
  if (!REQUIRED_ONNX.every((f) => existsSync(join(dir, f)))) return false
  return DECODER_CANDIDATES.some((f) => existsSync(join(dir, f)))
}

export function listModels(): ModelInfo[] {
  return MODEL_DEFS.map((m) => ({ ...m, cached: isCached(m.id) }))
}

async function dirSize(dir: string): Promise<number> {
  let total = 0
  const { readdir } = await import('node:fs/promises')
  const walk = async (d: string): Promise<void> => {
    let entries
    try {
      entries = await readdir(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = join(d, e.name)
      if (e.isDirectory()) await walk(p)
      else {
        try {
          total += (await stat(p)).size
        } catch {
          /* ignore */
        }
      }
    }
  }
  await walk(dir)
  return total
}

const HF_BASE = 'https://huggingface.co'

async function remoteSize(url: string): Promise<number> {
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow' })
    if (!res.ok) return 0
    const len = res.headers.get('content-length')
    return len ? Number(len) : 0
  } catch {
    return 0
  }
}

/** Model keys with a download already running, so a repeat click can't start a second. */
const inFlight = new Set<string>()

/**
 * Download (or refresh) a model into the cache. Reports 0-100 progress.
 *
 * Serialised per model and size-verified: two concurrent downloads of the same model
 * write the same files at once and interleave into garbage ONNX weights, and a
 * truncated weight file loads fine but corrupts the runtime — which is what crashed
 * the app. So a partial transfer must never become the final file.
 */
export async function downloadModel(
  key: string,
  onProgress: (p: ModelDownloadProgress) => void
): Promise<void> {
  if (inFlight.has(key)) return
  inFlight.add(key)
  try {
    await downloadModelInner(key, onProgress)
  } finally {
    inFlight.delete(key)
  }
}

async function downloadModelInner(
  key: string,
  onProgress: (p: ModelDownloadProgress) => void
): Promise<void> {
  const def = getModelDef(key)
  const dir = modelDir(def.id)
  const base = `${HF_BASE}/${def.id}/resolve/main/`

  const files = [...CONFIG_FILES, ...REQUIRED_ONNX]

  // The ASR pipeline only needs the *merged* decoder. Download that one if present,
  // otherwise fall back to the plain decoder — avoids pulling ~80 MB of unused weights.
  for (const cand of DECODER_CANDIDATES) {
    if ((await remoteSize(base + cand)) > 0) {
      files.push(cand)
      break
    }
  }

  // Pre-flight: which files exist and how big are they?
  const planned: Array<{ rel: string; url: string; size: number }> = []
  for (const rel of files) {
    const url = base + rel
    const size = await remoteSize(url)
    if (size > 0) planned.push({ rel, url, size })
  }
  if (!planned.some((p) => p.rel.includes('encoder_model_quantized'))) {
    throw new Error(`Model files not found for ${def.id}. Check your internet connection.`)
  }
  const total = planned.reduce((a, p) => a + p.size, 0)
  let received = 0

  for (const file of planned) {
    const dest = join(dir, file.rel)
    await mkdir(dirname(dest), { recursive: true })
    // A unique temp name per attempt, so even if two runs ever overlap they can't
    // write to the same file.
    const tmp = `${dest}.part-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const res = await fetch(file.url)
    if (!res.ok || !res.body) throw new Error(`Failed to download ${file.rel} (${res.status})`)
    const expected = Number(res.headers.get('content-length')) || file.size
    let bytes = 0
    const ws = createWriteStream(tmp)
    try {
      // Stream through pipeline so backpressure is respected and write errors are
      // surfaced. A manual `ws.write()` loop buffers the whole file in memory when
      // the disk can't keep up — a real risk for the ~1 GB large-v3 model.
      await pipeline(
        Readable.fromWeb(res.body as any),
        async function* (source: AsyncIterable<Uint8Array>) {
          for await (const chunk of source) {
            bytes += chunk.length
            received += chunk.length
            onProgress({
              key,
              progress: total ? Math.min(99, Math.round((received / total) * 100)) : 0,
              message: `Downloading ${file.rel.split('/').pop()}`
            })
            yield Buffer.from(chunk)
          }
        },
        ws
      )
    } catch (err) {
      await rm(tmp, { force: true }).catch(() => {})
      throw err
    }
    if (expected > 0 && bytes !== expected) {
      await rm(tmp, { force: true }).catch(() => {})
      throw new Error(`Download of ${file.rel} was incomplete (${bytes}/${expected} bytes). Try again.`)
    }
    await rename(tmp, dest)
  }

  onProgress({ key, progress: 100, message: 'Ready', done: true })
}

export async function deleteModel(key: string): Promise<void> {
  const def = getModelDef(key)
  await rm(modelDir(def.id), { recursive: true, force: true })
}

export async function modelDiskUsage(key: string): Promise<number> {
  return dirSize(modelDir(getModelDef(key).id))
}
