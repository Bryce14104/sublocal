import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatTimestamp,
  formatClock,
  parseTimestamp,
  reflow,
  toSrt,
  toVtt,
  toPlainText,
  toMarkdown,
  toCsv,
  toFcpXml,
  exportContent
} from '../src/shared/format.ts'

const opts = {
  includeTimestamps: true,
  includeSpeakers: true,
  maxCharsPerLine: 42,
  maxLinesPerCaption: 2
}
const seg = (over: Record<string, unknown> = {}) => ({ id: 1, start: 0, end: 1, text: 'hello world', ...over }) as any

// ---------------------------------------------------------------------------
// formatTimestamp — the ",1000" carry bug
// ---------------------------------------------------------------------------
test('formatTimestamp: basic and comma/period variants', () => {
  assert.equal(formatTimestamp(0), '00:00:00,000')
  assert.equal(formatTimestamp(12.3456), '00:00:12,346')
  assert.equal(formatTimestamp(12.3456, false), '00:00:12.346')
  assert.equal(formatTimestamp(3661.5), '01:01:01,500')
})

test('formatTimestamp: carries instead of emitting an invalid ,1000', () => {
  assert.equal(formatTimestamp(1.9996), '00:00:02,000')
  assert.equal(formatTimestamp(59.9996), '00:01:00,000')
  assert.equal(formatTimestamp(3599.9999), '01:00:00,000')
  for (const t of [1.9996, 0.9996, 59.9996, 3599.9999, 1.9999999]) {
    assert.ok(!/,\d{4}/.test(formatTimestamp(t)), `no 4-digit ms for ${t}`)
    assert.ok(/,\d{3}$/.test(formatTimestamp(t)))
  }
})

test('formatTimestamp: clamps bad input to zero', () => {
  assert.equal(formatTimestamp(-5), '00:00:00,000')
  assert.equal(formatTimestamp(NaN), '00:00:00,000')
  assert.equal(formatTimestamp(Infinity), '00:00:00,000')
})

test('formatClock: omits the hour until needed', () => {
  assert.equal(formatClock(63), '1:03')
  assert.equal(formatClock(3663), '1:01:03')
})

// ---------------------------------------------------------------------------
// parseTimestamp — MM:SS used to parse as bare seconds
// ---------------------------------------------------------------------------
test('parseTimestamp: accepts HH:MM:SS, MM:SS and seconds', () => {
  assert.equal(parseTimestamp('1:30'), 90) // MM:SS
  assert.equal(parseTimestamp('12:03'), 723) // MM:SS
  assert.equal(parseTimestamp('1:02:03'), 3723) // H:MM:SS
  assert.equal(parseTimestamp('45'), 45)
  assert.equal(parseTimestamp('1:02:03,250'), 3723.25)
  assert.equal(parseTimestamp('0:00:01.5'), 1.5)
})

test('parseTimestamp: rejects junk and empty input', () => {
  assert.equal(parseTimestamp(''), null)
  assert.equal(parseTimestamp('   '), null)
  assert.equal(parseTimestamp('abc'), null)
  assert.equal(parseTimestamp('1:2:3:4'), null)
})

// ---------------------------------------------------------------------------
// reflow — cues must not overlap or overrun the segment
// ---------------------------------------------------------------------------
test('reflow: keeps a short segment to a single caption with a minimum length', () => {
  const out = reflow([seg({ start: 0, end: 0.1, text: 'hi' })], opts)
  assert.equal(out.length, 1)
  assert.equal(out[0].start, 0)
  assert.equal(out[0].end, 0.4)
})

test('reflow: wraps and splits into monotonic, non-overlapping cues inside the segment', () => {
  const text = 'a b c d e f g h i j k l m n o p q r s t u v w x y z'
  const out = reflow([seg({ start: 0, end: 1, text })], { ...opts, maxCharsPerLine: 12, maxLinesPerCaption: 2 })
  assert.ok(out.length > 1)
  for (const c of out) assert.ok(c.lines.length <= 2)
  for (let i = 1; i < out.length; i++) {
    assert.ok(out[i].start >= out[i - 1].end - 1e-9, 'no overlap')
  }
  assert.equal(out[0].start, 0)
  // Last cue ends at the segment end (padded to 0.4s minimum), never past it.
  assert.ok(out[out.length - 1].end <= 1 + 1e-9)
  assert.ok(out[out.length - 1].end >= 1 - 1e-9)
})

test('reflow: every cue has a positive duration and carries the speaker', () => {
  const out = reflow([seg({ text: 'one two three four five six seven eight nine ten eleven', speaker: 'A' })], {
    ...opts,
    maxCharsPerLine: 10,
    maxLinesPerCaption: 1
  })
  for (const c of out) {
    assert.ok(c.end > c.start)
    assert.equal(c.speaker, 'A')
  }
})

// ---------------------------------------------------------------------------
// exporters
// ---------------------------------------------------------------------------
test('toSrt: numbered blocks, valid timestamps, trailing newline', () => {
  const srt = toSrt([seg({ start: 1.9996, end: 3.9996, text: 'hi' })], opts)
  assert.match(srt, /^1\n00:00:02,000 --> 00:00:04,000\nhi\n$/)
})

test('toVtt: WEBVTT header and period timestamps', () => {
  const vtt = toVtt([seg({ start: 0, end: 1, text: 'hi' })], opts)
  assert.match(vtt, /^WEBVTT\n\n/)
  assert.match(vtt, /00:00:00\.000 --> 00:00:01\.000/)
})

test('toPlainText and toMarkdown include/exclude timestamps', () => {
  assert.equal(toPlainText([seg({ text: 'hi' })], { ...opts, includeTimestamps: false }), 'hi')
  assert.match(toPlainText([seg({ text: 'hi' })], opts), /^\[00:00:00\.000\] hi$/)
  assert.ok(toMarkdown([seg({ text: 'hi' })], opts).includes('- **`00:00:00.000`** hi'))
})

test('toCsv: quotes are doubled and formulas are neutralised', () => {
  const csv = toCsv([seg({ text: 'say "hi"' }), seg({ id: 2, start: 2, end: 3, text: '=1+1' })], opts)
  const [header, row1, row2] = csv.trimEnd().split('\n')
  assert.equal(header, 'start_seconds,start_timecode,end_seconds,end_timecode,speaker,text')
  assert.ok(row1.includes('"say ""hi"""'))
  assert.ok(row2.includes("\"'=1+1\""))
})

test('toFcpXml: escapes XML and drops XML-invalid control characters', () => {
  const xml = toFcpXml([seg({ text: 'A & B <c> \u0007 end' })], opts, 'My <Show>')
  assert.ok(xml.includes('A &amp; B &lt;c&gt;'))
  assert.ok(xml.includes('My &lt;Show&gt;'))
  assert.ok(!xml.includes('\u0007'))
  assert.match(xml, /^<\?xml version="1\.0"/)
})

test('exportContent: dispatches by format and defaults to srt', () => {
  assert.match(exportContent('vtt', [seg()], opts), /^WEBVTT/)
  assert.match(exportContent('txt', [seg()], opts), /hello world/)
  assert.match(exportContent('nonsense', [seg()], opts), /^1\n/)
})
