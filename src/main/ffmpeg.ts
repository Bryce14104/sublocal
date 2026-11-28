import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile, rm, unlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ffmpegStatic from 'ffmpeg-static'

/**
 * Resolve a usable ffmpeg binary.
 * - In a packaged app, ffmpeg-static lives in app.asar.unpacked and must be executed from there.
 * - Falls back to a system ffmpeg (e.g. Homebrew) if the bundled one is missing.
 */
export function resolveFfmpeg(): string {
  const bundled = (ffmpegStatic as unknown as string | null) ?? null
  if (bundled) {
    const unpacked = bundled.replace('app.asar', 'app.asar.unpacked')
    if (existsSync(unpacked)) return unpacked
  }
  return 'ffmpeg'
}

export interface RunOptions {
  onProgress?: (seconds: number) => void
  duration?: number
  cwd?: string
}

const TIME_RE = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/
const DURATION_RE = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/

function hms(h: string, m: string, s: string): number {
  return Number(h) * 3600 + Number(m) * 60 + Number(s)
}

/** Run ffmpeg and resolve when it exits. Rejects with the tail of stderr on failure. */
export function runFfmpeg(args: string[], opts: RunOptions = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const bin = resolveFfmpeg()
    const proc = spawn(bin, args, { cwd: opts.cwd })
    let stderr = ''
    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      stderr += text
      if (stderr.length > 20000) stderr = stderr.slice(-20000)
      if (opts.onProgress) {
        const m = TIME_RE.exec(text)
        if (m) opts.onProgress(hms(m[1], m[2], m[3]))
      }
    })
    proc.on('error', reject)
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited with code ${code}\n${stderr.slice(-1500)}`))
    })
  })
}

export interface ExtractedAudio {
  pcm: Float32Array
  duration: number
}

/**
 * Decode any audio/video file to 16 kHz mono float32 PCM (what Whisper expects).
 * Duration is parsed from ffmpeg's own output so we don't need a separate ffprobe binary.
 */
export async function extractAudio(
  inputPath: string,
  onProgress?: (fraction: number) => void
): Promise<ExtractedAudio> {
  const outPath = join(tmpdir(), `sublocal-${Date.now()}-${Math.random().toString(36).slice(2)}.f32`)
  let duration = 0

  try {
    await new Promise<void>((resolve, reject) => {
      const bin = resolveFfmpeg()
      const proc = spawn(bin, [
        '-hide_banner',
        '-i',
        inputPath,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-f',
        'f32le',
        '-acodec',
        'pcm_f32le',
        '-y',
        outPath
      ])
      let stderr = ''
      proc.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString()
        stderr += text
        if (!duration) {
          const d = DURATION_RE.exec(stderr)
          if (d) duration = hms(d[1], d[2], d[3])
        }
        const t = TIME_RE.exec(text)
        if (t && duration > 0 && onProgress) {
          onProgress(Math.min(1, hms(t[1], t[2], t[3]) / duration))
        }
      })
      proc.on('error', reject)
      proc.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`ffmpeg audio extraction failed (code ${code})\n${stderr.slice(-1500)}`))
      })
    })

    const buf = await readFile(outPath)
    // Copy into a tightly-sized, 4-byte-aligned buffer for a valid Float32Array view.
    const aligned = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    const pcm = new Float32Array(aligned)
    return { pcm, duration }
  } finally {
    await unlink(outPath).catch(() => {})
  }
}

export interface BurnInOptions {
  videoPath: string
  srt: string
  outputPath: string
  fontSize?: number
  fontName?: string
  primaryColor?: string // ASS &HAABBGGRR
  outline?: number
  marginV?: number
  bold?: boolean
  boxed?: boolean // opaque caption box (BorderStyle=3) vs outline only (BorderStyle=1)
  backColor?: string // ASS &HAABBGGRR for the caption box
  onProgress?: (fraction: number) => void
}

/**
 * Burn subtitles into the video with ffmpeg + libass.
 * We run inside the temp dir with a relative subtitle filename so we never have to
 * escape absolute paths inside the filter graph (a classic source of breakage on Windows).
 */
export async function burnInSubtitles(opts: BurnInOptions): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'sublocal-burn-'))
  try {
    await writeFile(join(dir, 'subs.srt'), opts.srt, 'utf8')

    const styleParts: string[] = []
    if (opts.fontName) styleParts.push(`FontName=${opts.fontName}`)
    if (opts.fontSize) styleParts.push(`FontSize=${opts.fontSize}`)
    if (opts.primaryColor) styleParts.push(`PrimaryColour=${opts.primaryColor}`)
    if (opts.outline != null) styleParts.push(`Outline=${opts.outline}`)
    if (opts.marginV != null) styleParts.push(`MarginV=${opts.marginV}`)
    styleParts.push(`Shadow=0`)
    styleParts.push(opts.bold ? 'Bold=1' : 'Bold=0')
    if (opts.boxed) {
      styleParts.push('BorderStyle=3')
      if (opts.backColor) styleParts.push(`BackColour=${opts.backColor}`)
    } else {
      styleParts.push('BorderStyle=1')
    }

    const vf = `subtitles=subs.srt:force_style='${styleParts.join(',')}'`

    let duration = 0
    await new Promise<void>((resolve, reject) => {
      const bin = resolveFfmpeg()
      const proc = spawn(
        bin,
        [
          '-hide_banner',
          '-i',
          opts.videoPath,
          '-vf',
          vf,
          '-c:v',
          'libx264',
          '-preset',
          'medium',
          '-crf',
          '20',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-movflags',
          '+faststart',
          '-y',
          opts.outputPath
        ],
        { cwd: dir }
      )
      let stderr = ''
      proc.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString()
        stderr += text
        if (!duration) {
          const d = DURATION_RE.exec(stderr)
          if (d) duration = hms(d[1], d[2], d[3])
        }
        const t = TIME_RE.exec(text)
        if (t && duration > 0 && opts.onProgress) {
          opts.onProgress(Math.min(1, hms(t[1], t[2], t[3]) / duration))
        }
      })
      proc.on('error', reject)
      proc.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`ffmpeg burn-in failed (code ${code})\n${stderr.slice(-1500)}`))
      })
    })
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
