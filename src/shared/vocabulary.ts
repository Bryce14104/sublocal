/**
 * Vocabulary correction.
 *
 * Whisper's prompt only *biases* the decoder — it can still misspell names and brands.
 * This pass canonicalizes the output afterwards, so terms in your vocabulary are spelled
 * exactly right:
 *
 *   - Exact (case-insensitive) matches are always rewritten to the canonical spelling,
 *     e.g. "github" -> "GitHub".
 *   - Near-misses are fuzzy-matched against each term and rewritten, e.g.
 *     "kubernets" -> "Kubernetes", "postgres" -> "PostgreSQL", "sub local" -> "SubLocal".
 *   - Explicit rules with `=>` (or `->` / `=`) force an exact replacement, e.g.
 *     "so below call => SubLocal".
 *
 * Pure functions — used by the main process (during transcription) and the renderer
 * (re-apply to an existing transcript).
 */
import type { TranscriptSegment } from './types'

export interface VocabRule {
  from: string
  canonical: string
}

const MAX_TERMS = 400
const MAX_PHRASE_WORDS = 4

/**
 * Case-fold and drop spaces/hyphens/underscores so "sub local", "Sub-Local" and
 * "SubLocal" compare equal. Other punctuation (`.`, `#`, `+`, `&` …) is kept, so a
 * term like ".NET" or "C++" can't collapse onto the ordinary word "net" or "c".
 */
function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s\-_'’]+/g, '')
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = new Array<number>(b.length + 1)
  let curr = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    const swap = prev
    prev = curr
    curr = swap
  }
  return prev[b.length]
}

function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length)
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max
}

function wordCount(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length
}

/**
 * Does this phrase count as the rule's term?
 *
 * Matching is deliberately conservative so we never eat a neighbouring word:
 *   A. exact match ignoring case/punctuation/spaces
 *   B. word-count differs by exactly 1 and the concatenation is identical
 *      ("sub local" -> "SubLocal", "graph ql" -> "GraphQL")
 *   C. single-word term vs single-word phrase, fuzzy (length >= 5)
 *      ("kubernets" -> "Kubernetes", "postgres" -> "PostgreSQL")
 *   D. same word count (>= 2), fuzzy with a tight length guard
 */
function isMatch(phrase: string, rule: VocabRule): boolean {
  const a = normalize(phrase)
  const b = normalize(rule.from)
  if (!a || !b) return false
  // Exact, ignoring case / spaces / punctuation: "sub local" === "SubLocal".
  if (a === b) return true
  // Never fuzzy-match short terms — too easy to hit common words.
  if (b.length <= 4) return false

  const min = b.length <= 7 ? 0.8 : 0.75
  const sim = similarity(a, b)
  const pw = wordCount(phrase)
  const rw = wordCount(rule.from)

  // Fuzzy only within the same word count, so we never swallow a neighbouring word.
  if (pw === 1 && rw === 1) return sim >= min
  if (pw === rw && pw >= 2 && Math.abs(a.length - b.length) <= 2) return sim >= min
  return false
}

export function parseVocabulary(input: string): VocabRule[] {
  if (!input) return []
  const raw = input
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/^["'“”]+|["'“”]+$/g, ''))
    .filter(Boolean)

  const rules: VocabRule[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    const m = /^(.*?)\s*(?:=>|->|=)\s*(.+)$/.exec(entry)
    const from = (m ? m[1] : entry).trim()
    const canonical = (m ? m[2] : entry).trim()
    if (!from || !canonical) continue
    const key = normalize(from)
    if (!key || seen.has(key)) continue
    seen.add(key)
    rules.push({ from, canonical })
    if (rules.length >= MAX_TERMS) break
  }
  return rules
}

interface TextResult {
  text: string
  changed: boolean
  multiWord: boolean
}

/** Rewrite a single string using the rules, preserving surrounding punctuation. */
function correctText(text: string, rules: VocabRule[]): TextResult {
  const tokens: Array<{ value: string; start: number; end: number }> = []
  // Letters/digits plus internal hyphens. Apostrophes are excluded so possessives
  // ("github's") keep their "'s" when the stem is corrected.
  const re = /[\p{L}\p{N}][\p{L}\p{N}\-]*/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    tokens.push({ value: m[0], start: m.index, end: m.index + m[0].length })
  }
  if (!tokens.length) return { text, changed: false, multiWord: false }

  const out: string[] = []
  let cursor = 0
  let changed = false
  let multiWord = false
  let i = 0
  // The window must cover both a rule longer than MAX_PHRASE_WORDS *and* the normal
  // case of a multi-word phrase collapsing onto a one-word rule ("sub local" ->
  // "SubLocal"), so take the larger of the two rather than the smaller.
  const phraseWindow = Math.max(
    MAX_PHRASE_WORDS,
    rules.reduce((m, r) => Math.max(m, wordCount(r.from)), 1)
  )

  while (i < tokens.length) {
    let matched = false
    const maxN = Math.min(phraseWindow, tokens.length - i)
    for (let n = maxN; n >= 1; n--) {
      const phrase = tokens
        .slice(i, i + n)
        .map((t) => t.value)
        .join(' ')
      const rule = rules.find((r) => isMatch(phrase, r))
      if (rule) {
        out.push(text.slice(cursor, tokens[i].start))
        out.push(rule.canonical)
        cursor = tokens[i + n - 1].end
        i += n
        matched = true
        if (tokens[i - 1].value !== rule.canonical || n > 1) changed = true
        if (n > 1) multiWord = true
        break
      }
    }
    if (!matched) i++
  }

  out.push(text.slice(cursor))
  return { text: out.join(''), changed, multiWord }
}

export interface VocabularyResult {
  segments: TranscriptSegment[]
  corrections: number
}

/** Apply the vocabulary to every segment. Also fixes word-level timings where possible. */
export function applyVocabulary(segments: TranscriptSegment[], input: string): VocabularyResult {
  const rules = parseVocabulary(input)
  if (!rules.length) return { segments, corrections: 0 }

  let corrections = 0
  const next = segments.map((seg) => {
    const res = correctText(seg.text, rules)
    if (!res.changed) return seg
    corrections++
    const updated: TranscriptSegment = { ...seg, text: res.text }
    if (seg.words && seg.words.length) {
      if (res.multiWord) {
        // Multi-word rewrite invalidates word offsets — fall back to plain text.
        updated.words = undefined
      } else {
        updated.words = seg.words.map((w) => ({ ...w, text: correctText(w.text, rules).text }))
      }
    }
    return updated
  })

  return { segments: next, corrections }
}
