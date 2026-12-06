import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile, rm, unlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import ffmpegStatic from 'ffmpeg-static'
import { buildAss, type AssStyle } from '@shared/ass'
import type { Caption } from '@shared/types'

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
        if (code === 0) {
          resolve()
          return
        }
        // Turn ffmpeg's cryptic failures into something a person can act on.
        if (/does not contain any stream/i.test(stderr)) {
          reject(
            new Error(
              `${basename(inputPath)} has no audio track, so there is nothing to transcribe. ` +
                'Pick a file that has sound.'
            )
          )
        } else if (/Invalid data found|moov atom not found|could not find codec parameters/i.test(stderr)) {
          reject(new Error(`${basename(inputPath)} could not be read — it may be damaged or in an unsupported format.`))
        } else {
          reject(
            new Error(`Could not read the audio from ${basename(inputPath)} (ffmpeg code ${code}).\n${stderr.slice(-600)}`)
          )
        }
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

export interface VideoInfo {
  width: number
  height: number
  duration: number
}

/**
 * Read the first video stream's dimensions (and duration) so subtitle sizes can be
 * expressed in real pixels. `ffmpeg -i <file>` exits non-zero and prints the info to
 * stderr, which is expected.
 */
export function probeVideo(inputPath: string): Promise<VideoInfo> {
  return new Promise((resolve) => {
    const proc = spawn(resolveFfmpeg(), ['-hide_banner', '-i', inputPath])
    let stderr = ''
    let settled = false
    const finish = (info: VideoInfo): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(info)
    }
    // `ffmpeg -i` exits almost immediately. If it somehow hangs, fall back to the
    // defaults instead of wedging the burn-in forever.
    const timer = setTimeout(() => {
      proc.kill('SIGKILL')
      finish({ width: 1920, height: 1080, duration: 0 })
    }, 15000)
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    proc.on('error', () => finish({ width: 1920, height: 1080, duration: 0 }))
    proc.on('close', () => {
      const vi = stderr.indexOf('Video:')
      const slice = vi >= 0 ? stderr.slice(vi) : stderr
      const dim = /,\s*(\d{2,5})x(\d{2,5})[\s,\[]/.exec(slice)
      const d = DURATION_RE.exec(stderr)
      let width = dim ? Number(dim[1]) : 1920
      let height = dim ? Number(dim[2]) : 1080
      // Respect rotation metadata (a portrait phone clip reports landscape dimensions).
      if (/rotation of (-?90|270)|rotate\s*[:=]?\s*(-?90|270)/i.test(slice)) {
        ;[width, height] = [height, width]
      }
      finish({ width, height, duration: d ? hms(d[1], d[2], d[3]) : 0 })
    })
  })
}

export interface BurnInOptions {
  videoPath: string
  captions: Caption[]
  style: AssStyle
  includeSpeakers: boolean
  outputPath: string
  onProgress?: (fraction: number) => void
}

/**
 * Burn subtitles into the video with ffmpeg + libass.
 *
 * We generate our own ASS with PlayResX/Y set to the real video size (see shared/ass.ts)
 * so font sizes and margins are in true pixels. The ASS lives in the temp dir and is
 * referenced by a relative filename, so no path escaping is ever needed.
 */
export async function burnInSubtitles(opts: BurnInOptions): Promise<void> {
  const info = await probeVideo(opts.videoPath)
  const ass = buildAss(opts.captions, opts.style, info.width, info.height, opts.includeSpeakers)
  const dir = await mkdtemp(join(tmpdir(), 'sublocal-burn-'))

  try {
    await writeFile(join(dir, 'subs.ass'), ass, 'utf8')

    let duration = info.duration
    await new Promise<void>((resolve, reject) => {
      const bin = resolveFfmpeg()
      const proc = spawn(
        bin,
        [
          '-hide_banner',
          '-i',
          opts.videoPath,
          '-vf',
          'subtitles=subs.ass',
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
