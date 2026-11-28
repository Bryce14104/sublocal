import type { TranscriptSegment } from '@shared/types'
import { formatTimestamp } from './time'

export function toSrt(segments: TranscriptSegment[]): string {
  return segments
    .map((seg, i) => {
      const start = formatTimestamp(seg.start, true)
      const end = formatTimestamp(Math.max(seg.end, seg.start + 0.001), true)
      return `${i + 1}\n${start} --> ${end}\n${seg.text.trim()}`
    })
    .join('\n\n')
    .concat('\n')
}

export function toVtt(segments: TranscriptSegment[]): string {
  const body = segments
    .map((seg) => {
      const start = formatTimestamp(seg.start, false)
      const end = formatTimestamp(Math.max(seg.end, seg.start + 0.001), false)
      return `${start} --> ${end}\n${seg.text.trim()}`
    })
    .join('\n\n')
  return `WEBVTT\n\n${body}\n`
}

export function toPlainText(segments: TranscriptSegment[]): string {
  return segments.map((s) => s.text.trim()).join('\n')
}
