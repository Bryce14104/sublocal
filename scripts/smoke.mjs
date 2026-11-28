// Standalone smoke test for the core transcription path.
// Verifies ffmpeg audio extraction + transformers.js Whisper inference work on this machine.
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ffmpegPath from 'ffmpeg-static'

const input = process.argv[2]
if (!input) {
  console.error('usage: node scripts/smoke.mjs <media-file>')
  process.exit(1)
}

const out = join(tmpdir(), `sublocal-smoke-${Date.now()}.f32`)
const r = spawnSync(
  ffmpegPath,
  ['-hide_banner', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-acodec', 'pcm_f32le', '-y', out],
  { encoding: 'utf8' }
)
if (r.status !== 0) {
  console.error(r.stderr)
  process.exit(1)
}
const buf = readFileSync(out)
const pcm = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
console.log(`pcm samples: ${pcm.length} (${(pcm.length / 16000).toFixed(1)}s)`)

const { pipeline, env } = await import('@huggingface/transformers')
env.cacheDir = mkdtempSync(join(tmpdir(), 'hf-smoke-'))
env.allowLocalModels = false

console.log('loading Xenova/whisper-tiny.en (q8)…')
const t0 = Date.now()
const transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', {
  dtype: 'q8',
  progress_callback: (d) => {
    if (d?.status === 'progress' && typeof d.progress === 'number') {
      process.stdout.write(`\r  ${d.file ?? ''} ${Math.round(d.progress)}%            `)
    }
  }
})
console.log(`\nmodel ready in ${((Date.now() - t0) / 1000).toFixed(1)}s`)

console.log('transcribing…')
const t1 = Date.now()
const res = await transcriber(pcm, { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 })
console.log(`transcribed in ${((Date.now() - t1) / 1000).toFixed(1)}s`)
console.log('text:', JSON.stringify(res.text))
console.log('chunks:', res.chunks?.length)
console.log(JSON.stringify(res.chunks?.slice(0, 5), null, 2))