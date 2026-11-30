import { mkdir, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { transcribeIsolated } from './isolated'
import { canTranscribe, recordUsage } from './license'
import { exportContent } from '@shared/format'
import type { BatchRequest, BatchItemProgress } from '@shared/types'

/**
 * Cancellation token. `cancelBatch()` bumps it and every run claims its own value, so
 * a cancelled run stops even if a new run has started in between — a plain boolean
 * would be reset by the new run and let the old loop carry on.
 */
let runToken = 0

export function cancelBatch(): void {
  runToken++
}

/**
 * Transcribe a list of files one after another and write a subtitle/transcript file
 * for each into the chosen output directory. Progress is reported per file.
 */
export async function runBatch(
  req: BatchRequest,
  onProgress: (item: BatchItemProgress) => void
): Promise<void> {
  const myToken = ++runToken
  const isCancelled = (): boolean => runToken !== myToken
  await mkdir(req.outputDir, { recursive: true })
  const total = req.files.length

  for (let i = 0; i < req.files.length; i++) {
    if (isCancelled()) break
    const path = req.files[i]
    const name = basename(path)
    const base = { path, name, index: i, total }

    // Re-check the licence/trial before *every* file. A queued batch easily outlasts
    // the free minutes, and checking only once up front let a single run transcribe
    // an unbounded amount of audio for free.
    const { allowed } = await canTranscribe()
    if (!allowed) {
      onProgress({ ...base, status: 'error', progress: 0, error: 'Free trial minutes are used up' })
      throw new Error('TRIAL_EXHAUSTED')
    }

    try {
      onProgress({ ...base, status: 'transcribing', progress: 0, message: 'Transcribing…' })

      const result = await transcribeIsolated(
        path,
        {
          model: req.model,
          language: req.language,
          translate: req.translate,
          vocabulary: req.vocabulary
        },
        (p) => onProgress({ ...base, status: 'transcribing', progress: p.progress ?? 0, message: p.message })
      )

      onProgress({ ...base, status: 'exporting', progress: 100, message: 'Writing file…' })

      // Bookkeeping must never turn a successful transcription into a failure.
      try {
        await recordUsage(result.duration / 60)
      } catch (err) {
        console.error('Failed to record trial usage:', err)
      }

      const outName = basename(path, extname(path)) + '.' + req.format
      const outPath = join(req.outputDir, outName)
      const content = exportContent(req.format, result.segments, req.options, basename(path))
      await writeFile(outPath, content, 'utf8')

      onProgress({ ...base, status: 'done', progress: 100, outputPath: outPath })
    } catch (err) {
      onProgress({ ...base, status: 'error', progress: 0, error: (err as Error).message ?? String(err) })
    }
  }
}
