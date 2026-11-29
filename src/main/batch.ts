import { mkdir, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { transcribeFile } from './transcriber'
import { recordUsage } from './license'
import { exportContent } from '@shared/format'
import type { BatchRequest, BatchItemProgress } from '@shared/types'

let cancelled = false

export function cancelBatch(): void {
  cancelled = true
}

/**
 * Transcribe a list of files one after another and write a subtitle/transcript file
 * for each into the chosen output directory. Progress is reported per file.
 */
export async function runBatch(
  req: BatchRequest,
  onProgress: (item: BatchItemProgress) => void
): Promise<void> {
  cancelled = false
  await mkdir(req.outputDir, { recursive: true })
  const total = req.files.length

  for (let i = 0; i < req.files.length; i++) {
    if (cancelled) break
    const path = req.files[i]
    const name = basename(path)
    const base = { path, name, index: i, total }

    try {
      onProgress({ ...base, status: 'transcribing', progress: 0, message: 'Transcribing…' })

      const result = await transcribeFile(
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

      await recordUsage(result.duration / 60)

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
