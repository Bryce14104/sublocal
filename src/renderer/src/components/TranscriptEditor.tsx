import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type * as React from 'react'
import type { TranscriptSegment } from '@shared/types'
import { formatTimestamp, parseTimestamp } from '@shared/format'

interface Props {
  segments: TranscriptSegment[]
  activeId: number | null
  currentTime: number
  onSeek: (seconds: number) => void
  onChange: (id: number, patch: Partial<TranscriptSegment>) => void
  onSplit: (id: number, at: number) => void
  onMerge: (id: number) => void
  onDelete: (id: number) => void
  onShiftAll: (delta: number) => void
  onReplaceAll: (find: string, replace: string, matchCase: boolean) => number
  showFind: boolean
  onToggleFind: () => void
}

function TimeField({
  value,
  onCommit
}: {
  value: number
  onCommit: (seconds: number) => void
}): React.JSX.Element {
  const [text, setText] = useState(() => formatTimestamp(value, true))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(formatTimestamp(value, true))
  }, [value])

  const commit = (): void => {
    const parsed = parseTimestamp(text)
    if (parsed != null) onCommit(parsed)
    else setText(formatTimestamp(value, true))
  }

  return (
    <input
      className="time-field"
      value={text}
      spellCheck={false}
      onFocus={() => (focused.current = true)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        focused.current = false
        commit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setText(formatTimestamp(value, true))
          e.currentTarget.blur()
        }
      }}
    />
  )
}

function Row({
  segment,
  index,
  isActive,
  currentTime,
  onSeek,
  onChange,
  onSplit,
  onMerge,
  onDelete,
  canMerge
}: {
  segment: TranscriptSegment
  index: number
  isActive: boolean
  currentTime: number
  onSeek: (s: number) => void
  onChange: (id: number, patch: Partial<TranscriptSegment>) => void
  onSplit: (id: number, at: number) => void
  onMerge: (id: number) => void
  onDelete: (id: number) => void
  canMerge: boolean
}): React.JSX.Element {
  const textRef = useRef<HTMLTextAreaElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [segment.text])

  useEffect(() => {
    if (isActive) rowRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [isActive])

  const canSplit = currentTime > segment.start + 0.1 && currentTime < segment.end - 0.1

  return (
    <div ref={rowRef} className={`row${isActive ? ' row-active' : ''}`}>
      <div className="row-head">
        <button className="row-index" onClick={() => onSeek(segment.start)} title="Jump to start">
          {index + 1}
        </button>
        <TimeField value={segment.start} onCommit={(v) => onChange(segment.id, { start: v })} />
        <span className="row-arrow">→</span>
        <TimeField value={segment.end} onCommit={(v) => onChange(segment.id, { end: v })} />
        {segment.speaker && <span className="speaker-tag">{segment.speaker}</span>}
        <div className="row-actions">
          <button
            className="chip"
            onClick={() => onSplit(segment.id, currentTime)}
            disabled={!canSplit}
            title="Split at playhead"
          >
            Split
          </button>
          <button className="chip" onClick={() => onMerge(segment.id)} disabled={!canMerge} title="Merge with next">
            Merge
          </button>
          <button className="chip chip-danger" onClick={() => onDelete(segment.id)} title="Delete">
            ✕
          </button>
        </div>
      </div>
      <textarea
        ref={textRef}
        className="row-text"
        value={segment.text}
        rows={1}
        spellCheck
        onChange={(e) => onChange(segment.id, { text: e.target.value })}
      />
    </div>
  )
}

export default function TranscriptEditor({
  segments,
  activeId,
  currentTime,
  onSeek,
  onChange,
  onSplit,
  onMerge,
  onDelete,
  onShiftAll,
  onReplaceAll,
  showFind,
  onToggleFind
}: Props): React.JSX.Element {
  const [offset, setOffset] = useState('0.5')
  const [find, setFind] = useState('')
  const [replace, setReplace] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [findMsg, setFindMsg] = useState<string | null>(null)
  const findTimer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (findTimer.current !== null) window.clearTimeout(findTimer.current)
    },
    []
  )

  const runReplace = (): void => {
    if (!find) return
    const n = onReplaceAll(find, replace, matchCase)
    setFindMsg(n ? `Replaced ${n} occurrence${n === 1 ? '' : 's'}` : 'No matches')
    if (findTimer.current !== null) window.clearTimeout(findTimer.current)
    findTimer.current = window.setTimeout(() => setFindMsg(null), 3500)
  }

  return (
    <aside className="editor">
      <div className="editor-tools">
        <span className="editor-count">
          {segments.length} segment{segments.length === 1 ? '' : 's'}
        </span>
        <button
          className={`chip${showFind ? ' chip-on' : ''}`}
          onClick={onToggleFind}
          title="Find & replace (Cmd/Ctrl+F)"
        >
          Find
        </button>
        <div className="offset-control" title="Shift every segment's timing by this many seconds">
          <span className="dim">offset</span>
          <input className="offset-input" value={offset} onChange={(e) => setOffset(e.target.value)} />
          <button
            className="chip"
            onClick={() => {
              const d = parseFloat(offset)
              if (!Number.isNaN(d)) onShiftAll(-d)
            }}
          >
            −
          </button>
          <button
            className="chip"
            onClick={() => {
              const d = parseFloat(offset)
              if (!Number.isNaN(d)) onShiftAll(d)
            }}
          >
            +
          </button>
        </div>
      </div>

      {showFind && (
        <div className="findbar">
          <input
            className="find-input"
            placeholder="Find"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runReplace()}
          />
          <input
            className="find-input"
            placeholder="Replace with"
            value={replace}
            onChange={(e) => setReplace(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runReplace()}
          />
          <label className="opt-check opt-check-inline">
            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
            <span>Aa</span>
          </label>
          <button className="chip chip-accent" onClick={runReplace} disabled={!find}>
            Replace all
          </button>
          {findMsg && <span className="find-msg">{findMsg}</span>}
        </div>
      )}

      <div className="rows">
        {segments.length === 0 && (
          <div className="rows-empty">
            No transcript yet. Choose a file and press <strong>Transcribe</strong>.
          </div>
        )}
        {segments.map((seg, i) => (
          <Row
            key={seg.id}
            segment={seg}
            index={i}
            isActive={seg.id === activeId}
            currentTime={currentTime}
            onSeek={onSeek}
            onChange={onChange}
            onSplit={onSplit}
            onMerge={onMerge}
            onDelete={onDelete}
            canMerge={i < segments.length - 1}
          />
        ))}
      </div>
    </aside>
  )
}
