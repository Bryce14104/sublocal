import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hexToAss, colorToAss, assTime, buildAss, type AssStyle } from '../src/shared/ass.ts'
import type { Caption } from '../src/shared/types.ts'

const style: AssStyle = {
  fontName: 'Arial',
  sizeFraction: 0.05,
  textColor: '#ffffff',
  boxed: false,
  boxColor: '#000000',
  outlinePx: 3,
  bold: false,
  marginFraction: 0.05
}
const cap = (over: Partial<Caption> = {}): Caption => ({ start: 0, end: 1, lines: ['hello'], ...over })

// ---------------------------------------------------------------------------
// colours
// ---------------------------------------------------------------------------
test('hexToAss: #RRGGBB and #RGB shorthand, reordered to BGR', () => {
  assert.equal(hexToAss('#ffffff'), '&H00FFFFFF')
  assert.equal(hexToAss('#000000'), '&H00000000')
  assert.equal(hexToAss('#abc'), '&H00CCBBAA')
  assert.equal(hexToAss('#fff'), '&H00FFFFFF')
})

test('colorToAss: decimal alpha is inverted', () => {
  assert.equal(colorToAss('rgba(0,0,0,0.5)'), '&H80000000')
  assert.equal(colorToAss('rgba(255,0,0,1)'), '&H000000FF')
  assert.equal(colorToAss('rgb(0,255,0)'), '&H0000FF00')
})

test('colorToAss: clamps bad values instead of emitting an invalid colour', () => {
  assert.equal(colorToAss('rgba(300,-5,0,2)'), '&H000000FF')
  for (const c of ['rgba(0,0,0,72%)', 'rgba(1,2,3,)', 'rgba(0,0,0,NaN)']) {
    const out = colorToAss(c)
    assert.match(out, /^&H[0-9A-F]{8}$/, `${c} -> ${out}`)
  }
})

// ---------------------------------------------------------------------------
// assTime — the ~1s carry bug
// ---------------------------------------------------------------------------
test('assTime: rounds to centiseconds and carries', () => {
  assert.equal(assTime(0), '0:00:00.00')
  assert.equal(assTime(12.345), '0:00:12.35')
  assert.equal(assTime(3661.5), '1:01:01.50')
  // 1.999s must become 2.00, not 2.99
  assert.equal(assTime(1.999), '0:00:02.00')
  assert.equal(assTime(1.995), '0:00:02.00')
  assert.equal(assTime(59.999), '0:01:00.00')
})

// ---------------------------------------------------------------------------
// buildAss
// ---------------------------------------------------------------------------
test('buildAss: PlayRes matches the real video size', () => {
  const ass = buildAss([cap()], style, 1920, 1080, false)
  assert.ok(ass.includes('PlayResX: 1920'))
  assert.ok(ass.includes('PlayResY: 1080'))
  assert.match(ass, /\[Events\]/)
  assert.match(ass, /Dialogue: 0,0:00:00\.00,0:00:01\.00,Default,,0,0,0,,hello/)
})

test('buildAss: the Style line always has exactly 23 fields', () => {
  const count = (ass: string): number => {
    const line = ass.split('\n').find((l) => l.startsWith('Style:'))!
    return line.split(',').length
  }
  assert.equal(count(buildAss([cap()], style, 1920, 1080, false)), 23)
  // A comma or newline in the font name must not shift the columns.
  assert.equal(count(buildAss([cap()], { ...style, fontName: 'Arial,Bold' }, 1920, 1080, false)), 23)
  assert.equal(count(buildAss([cap()], { ...style, fontName: 'Bad\nFont' }, 1920, 1080, false)), 23)
})

test('buildAss: neutralises override braces and converts newlines to \\N', () => {
  const ass = buildAss([cap({ lines: ['a{b}c', 'second'] })], style, 1920, 1080, false)
  assert.ok(ass.includes('a(b)c'))
  assert.ok(ass.includes('a(b)c\\Nsecond'))
  assert.ok(!ass.includes('{b}'))
})

test('buildAss: speaker prefix only when requested', () => {
  assert.ok(buildAss([cap({ speaker: 'Jane' })], style, 1920, 1080, true).includes(',,Jane: hello'))
  assert.ok(!buildAss([cap({ speaker: 'Jane' })], style, 1920, 1080, false).includes('Jane:'))
})

test('buildAss: end is clamped to at least start + 0.05', () => {
  const ass = buildAss([cap({ start: 5, end: 5 })], style, 1920, 1080, false)
  assert.match(ass, /Dialogue: 0,0:00:05\.00,0:00:05\.05,/)
})
