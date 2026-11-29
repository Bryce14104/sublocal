/**
 * Formatting + export logic shared by the main process (batch export) and the
 * renderer (interactive export). Pure functions only — no Node or DOM APIs.
 */
import type { TranscriptSegment, ExportOptions, Caption } from './types'

export type { Caption }

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  includeTimestamps: true,
  includeSpeakers: true,
  maxCharsPerLine: 42,
  maxLinesPerCaption: 2
}

function pad(n: number, width: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(width, '0')
}

/** Format seconds as HH:MM:SS,mmm (SRT) or HH:MM:SS.mmm (VTT). */
export function formatTimestamp(seconds: number, comma = true): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  // Round to the nearest millisecond *before* splitting into fields. Rounding the
  // fractional part on its own turns 1.9996s into an invalid ",1000" field instead
  // of carrying into the next second.
  let ms = Math.round(safe * 1000)
  const h = Math.floor(ms / 3600000)
  ms -= h * 3600000
  const m = Math.floor(ms / 60000)
  ms -= m * 60000
  const s = Math.floor(ms / 1000)
  ms -= s * 1000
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
  // The regex is greedy, so a two-part "MM:SS" leaves `b` undefined and puts the
  // minutes in `a` — checking `b` first is what makes MM:SS parse as minutes, not
  // bare seconds.
  if (b != null) return Number(a) * 3600 + Number(b) * 60 + secs // H:MM:SS
  if (a != null) return Number(a) * 60 + secs // MM:SS
  return secs
}

function wrap(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    if (!line) {
      line = w
    } else if ((line + ' ' + w).length <= maxChars) {
      line += ' ' + w
    } else {
      lines.push(line)
      line = w
    }
  }
  if (line) lines.push(line)
  return lines
}

/**
 * Wrap segment text to a max characters-per-line and split into caption blocks of at
 * most `maxLinesPerCaption` lines, distributing time proportionally by text length.
 */
export function reflow(segments: TranscriptSegment[], options: ExportOptions): Caption[] {
  const maxChars = Math.max(12, Math.round(options.maxCharsPerLine) || 42)
  const maxLines = Math.max(1, Math.round(options.maxLinesPerCaption) || 2)
  const out: Caption[] = []

  for (const seg of segments) {
    const lines = wrap(seg.text, maxChars)
    if (!lines.length) continue
    if (lines.length <= maxLines) {
      out.push({ start: seg.start, end: Math.max(seg.end, seg.start + 0.4), lines, speaker: seg.speaker })
      continue
    }
    const totalChars = lines.reduce((a, l) => a + l.length, 0) || 1
    // Deal the cues out as cumulative fractions of the segment span (padded to a 0.4s
    // minimum). Consecutive cues share a boundary, so they are strictly ordered, never
    // overlap, and the last ends exactly at the segment end rather than running past it.
    const span = Math.max(seg.end, seg.start + 0.4) - seg.start
    let acc = 0
    for (let i = 0; i < lines.length; i += maxLines) {
      const group = lines.slice(i, i + maxLines)
      const start = seg.start + (acc / totalChars) * span
      acc += group.reduce((a, l) => a + l.length, 0)
      const end = seg.start + (acc / totalChars) * span
      out.push({ start, end, lines: group, speaker: seg.speaker })
    }
  }
  return out
}

function speakerPrefix(seg: TranscriptSegment, options: ExportOptions): string {
  return options.includeSpeakers && seg.speaker ? `${seg.speaker}: ` : ''
}

export function toSrt(segments: TranscriptSegment[], options: ExportOptions = DEFAULT_EXPORT_OPTIONS): string {
  const captions = reflow(segments, options)
  return captions
    .map((c, i) => {
      const prefix = options.includeSpeakers && c.speaker ? `${c.speaker}: ` : ''
      return `${i + 1}\n${formatTimestamp(c.start, true)} --> ${formatTimestamp(Math.max(c.end, c.start + 0.001), true)}\n${prefix}${c.lines.join('\n')}`
    })
    .join('\n\n')
    .concat('\n')
}

export function toVtt(segments: TranscriptSegment[], options: ExportOptions = DEFAULT_EXPORT_OPTIONS): string {
  const captions = reflow(segments, options)
  const body = captions
    .map((c) => {
      const prefix = options.includeSpeakers && c.speaker ? `${c.speaker}: ` : ''
      return `${formatTimestamp(c.start, false)} --> ${formatTimestamp(Math.max(c.end, c.start + 0.001), false)}\n${prefix}${c.lines.join('\n')}`
    })
    .join('\n\n')
  return `WEBVTT\n\n${body}\n`
}

export function toPlainText(segments: TranscriptSegment[], options: ExportOptions = DEFAULT_EXPORT_OPTIONS): string {
  return segments
    .map((s) => {
      const prefix = options.includeTimestamps ? `[${formatTimestamp(s.start, false)}] ` : ''
      return `${prefix}${speakerPrefix(s, options)}${s.text.trim()}`
    })
    .join('\n')
}

export function toMarkdown(segments: TranscriptSegment[], options: ExportOptions = DEFAULT_EXPORT_OPTIONS): string {
  const body = segments
    .map((s) => {
      const stamp = options.includeTimestamps ? `**\`${formatTimestamp(s.start, false)}\`** ` : ''
      return `- ${stamp}${speakerPrefix(s, options)}${s.text.trim()}`
    })
    .join('\n')
  return `# Transcript\n\n${body}\n`
}

function csvCell(value: string): string {
  // Prefix anything a spreadsheet treats as a formula, so an exported transcript
  // can't run as active content when the CSV is opened in Excel or Sheets.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

/** Marker list (start, end, text) — importable into editors/Excel. */
export function toCsv(segments: TranscriptSegment[], options: ExportOptions = DEFAULT_EXPORT_OPTIONS): string {
  const header = 'start_seconds,start_timecode,end_seconds,end_timecode,speaker,text'
  const rows = segments.map((s) =>
    [
      s.start.toFixed(3),
      formatTimestamp(s.start, false),
      s.end.toFixed(3),
      formatTimestamp(s.end, false),
      csvCell(options.includeSpeakers ? (s.speaker ?? '') : ''),
      csvCell(s.text.trim())
    ].join(',')
  )
  return [header, ...rows].join('\n').concat('\n')
}

function xmlEscape(value: string): string {
  return value
    // XML 1.0 forbids these C0 control characters outright, so drop them rather
    // than emit FCPXML that Final Cut refuses to import.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const FPS = 25

function frames(seconds: number): string {
  return `${Math.max(0, Math.round(seconds * FPS))}/${FPS}s`
}

/**
 * Final Cut Pro X markers (FCPXML 1.9). Creates a project whose timeline carries one
 * marker per segment. Well-formed FCPXML; verify import in your NLE version.
 */
export function toFcpXml(
  segments: TranscriptSegment[],
  options: ExportOptions = DEFAULT_EXPORT_OPTIONS,
  name = 'SubLocal Transcript'
): string {
  const duration = segments.length ? segments[segments.length - 1].end : 1
  const safeName = xmlEscape(name)
  const markers = segments
    .map((s) => {
      const label = options.includeSpeakers && s.speaker ? `${s.speaker}: ${s.text.trim()}` : s.text.trim()
      return `            <marker start="${frames(s.start)}" duration="${frames(0.04)}" value="${xmlEscape(label)}"/>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r1" name="FFVideoFormat1080p25" frameDuration="1/25s" width="1920" height="1080"/>
    <asset id="r2" name="${safeName}" start="0s" duration="${frames(duration)}" hasVideo="1" format="r1" audioSources="1" audioChannels="2" audioRate="48000"/>
  </resources>
  <library>
    <event name="SubLocal">
      <project name="${safeName}">
        <sequence format="r1" duration="${frames(duration)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
            <asset-clip ref="r2" name="${safeName}" offset="0s" duration="${frames(duration)}" audioRole="dialogue">
${markers}
            </asset-clip>
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`
}

export function exportContent(
  format: string,
  segments: TranscriptSegment[],
  options: ExportOptions,
  name?: string
): string {
  switch (format) {
    case 'vtt':
      return toVtt(segments, options)
    case 'txt':
      return toPlainText(segments, options)
    case 'md':
      return toMarkdown(segments, options)
    case 'csv':
      return toCsv(segments, options)
    case 'fcpxml':
      return toFcpXml(segments, options, name)
    case 'srt':
    default:
      return toSrt(segments, options)
  }
}
