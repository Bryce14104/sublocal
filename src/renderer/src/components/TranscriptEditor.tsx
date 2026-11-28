import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type * as React from 'react'
import type { TranscriptSegment } from '@shared/types'
import { formatTimestamp, parseTimestamp } from '../lib/time'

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
}

function TimeField({
  value,
  onCommit,
  disabled
}: {
  value: number
  onCommit: (seconds: number) => void
  disabled?: boolean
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
      disabled={disabled}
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
  onSeek,
  onChange,
  onSplit,
  onMerge,
  onDelete,
  currentTime,
  canMerge
}: {
  segment: TranscriptSegment
  index: number
  isActive: boolean
  onSeek: (s: number) => void
  onChange: (id: number, patch: Partial<TranscriptSegment>) => void
  onSplit: (id: number, at: number) => void
  onMerge: (id: number) => void
  onDelete: (id: number) => void
  currentTime: number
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
        <div className="row-actions">
          <button className="chip" onClick={() => onSplit(segment.id, currentTime)} disabled={!canSplit} title="Split at playhead">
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
  onShiftAll
}: Props): React.JSX.Element {
  const [offset, setOffset] = useState('0.5')

  return (
    <aside className="editor">
      <div className="editor-tools">
        <span className="editor-count">
          {segments.length} segment{segments.length === 1 ? '' : 's'}
        </span>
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
