/** Timestamp helpers. SRT uses a comma before milliseconds, WebVTT uses a dot. */

function pad(n: number, width: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(width, '0')
}

/** Format seconds as HH:MM:SS,mmm (SRT) or HH:MM:SS.mmm (VTT). */
export function formatTimestamp(seconds: number, comma = true): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const ms = Math.round((safe % 1) * 1000)
  const total = Math.floor(safe)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)}${comma ? ',' : '.'}${pad(ms, 3)}`
}

/** Short clock for the transport bar, e.g. 12:03. */
export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const total = Math.floor(safe)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${pad(m, 2)}:${pad(s, 2)}` : `${m}:${pad(s, 2)}`
}

const TIME_RE = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:[.,]\d{1,3})?)$/

/** Parse a user-typed timestamp. Accepts HH:MM:SS,mmm, MM:SS.mmm, or plain seconds. */
export function parseTimestamp(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const match = TIME_RE.exec(trimmed)
  if (!match) return null
  const [, a, b, c] = match
  const secs = Number(c.replace(',', '.'))
  if (a != null && b != null) return Number(a) * 3600 + Number(b) * 60 + secs
  if (b != null) return Number(b) * 60 + secs
  return secs
}
