import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseVocabulary, applyVocabulary } from '../src/shared/vocabulary.ts'
import type { TranscriptSegment } from '../src/shared/types.ts'

const seg = (text: string, over: Partial<TranscriptSegment> = {}): TranscriptSegment => ({
  id: 1,
  start: 0,
  end: 1,
  text,
  ...over
})
const fix = (text: string, vocab: string): string => {
  const r = applyVocabulary([seg(text)], vocab)
  return r.segments[0].text
}

// ---------------------------------------------------------------------------
// parseVocabulary
// ---------------------------------------------------------------------------
test('parseVocabulary: splits on newlines/commas, strips quotes, dedupes', () => {
  assert.equal(parseVocabulary('GitHub, github, sub local').length, 2)
  assert.deepEqual(parseVocabulary('"GitHub"'), [{ from: 'GitHub', canonical: 'GitHub' }])
})

test('parseVocabulary: explicit rules with =>, -> and =', () => {
  assert.deepEqual(parseVocabulary('so below call => SubLocal'), [
    { from: 'so below call', canonical: 'SubLocal' }
  ])
  assert.deepEqual(parseVocabulary('a -> b'), [{ from: 'a', canonical: 'b' }])
  assert.deepEqual(parseVocabulary('a = b'), [{ from: 'a', canonical: 'b' }])
})

test('parseVocabulary: empty input yields no rules', () => {
  assert.deepEqual(parseVocabulary(''), [])
  assert.deepEqual(parseVocabulary('   '), [])
})

// ---------------------------------------------------------------------------
// applyVocabulary — canonicalisation
// ---------------------------------------------------------------------------
test('canonicalises exact (case-insensitive) matches', () => {
  assert.equal(fix('visit github today', 'GitHub'), 'visit GitHub today')
})

test('collapses a multi-word phrase onto a one-word term', () => {
  assert.equal(fix('i love sub local', 'SubLocal'), 'i love SubLocal')
})

test('fuzzy-matches a near miss', () => {
  assert.equal(fix('the kubernets cluster', 'Kubernetes'), 'the Kubernetes cluster')
})

test('explicit rule forces a reading that fuzzy would not', () => {
  assert.equal(fix('i use net daily', 'net => .NET'), 'i use .NET daily')
})

test('reaches a five-word rule (phrase window sizes to the longest rule)', () => {
  assert.equal(fix('the new york city marathon ran', 'new york city marathon => NYC Marathon'), 'the NYC Marathon ran')
})

// ---------------------------------------------------------------------------
// applyVocabulary — punctuation must not hijack common words
// ---------------------------------------------------------------------------
test('punctuation-only terms do not rewrite the plain word', () => {
  assert.equal(applyVocabulary([seg('I cast the net')], '.NET').corrections, 0)
  assert.equal(applyVocabulary([seg('vitamin c')], 'C++').corrections, 0)
  assert.equal(applyVocabulary([seg('a sharp note')], 'C#').corrections, 0)
})

// ---------------------------------------------------------------------------
// word-level timings
// ---------------------------------------------------------------------------
test('single-word correction updates word-level text too', () => {
  const s = seg('github rocks', {
    words: [
      { text: 'github', start: 0, end: 0.5 },
      { text: 'rocks', start: 0.5, end: 1 }
    ]
  })
  const out = applyVocabulary([s], 'GitHub').segments[0]
  assert.equal(out.text, 'GitHub rocks')
  assert.equal(out.words?.[0].text, 'GitHub')
})

test('multi-word rewrite drops word offsets (they no longer line up)', () => {
  const s = seg('sub local', {
    words: [
      { text: 'sub', start: 0, end: 0.5 },
      { text: 'local', start: 0.5, end: 1 }
    ]
  })
  const out = applyVocabulary([s], 'SubLocal').segments[0]
  assert.equal(out.text, 'SubLocal')
  assert.equal(out.words, undefined)
})

test('no rules (or no matches) leaves segments untouched', () => {
  const s = seg('hello there')
  assert.deepEqual(applyVocabulary([s], '').segments, [s])
  assert.equal(applyVocabulary([s], 'Kubernetes').corrections, 0)
})
