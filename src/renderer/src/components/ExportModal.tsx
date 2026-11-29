import { useMemo, useState } from 'react'
import type * as React from 'react'
import type { ExportFormat, ExportOptions, TranscriptSegment } from '@shared/types'
import { exportContent, formatTimestamp } from '@shared/format'
import Modal from './Modal'

interface Props {
  segments: TranscriptSegment[]
  options: ExportOptions
  defaultFormat: ExportFormat
  mediaName: string
  onOptions: (o: ExportOptions) => void
  onExport: (format: ExportFormat) => void
  onClose: () => void
}

const FORMATS: Array<{ id: ExportFormat; label: string; ext: string; desc: string }> = [
  { id: 'srt', label: 'SubRip', ext: '.srt', desc: 'Universal subtitles — YouTube, editors' },
  { id: 'vtt', label: 'WebVTT', ext: '.vtt', desc: 'Web players, YouTube, HTML5' },
  { id: 'txt', label: 'Plain text', ext: '.txt', desc: 'Readable transcript' },
  { id: 'md', label: 'Markdown', ext: '.md', desc: 'Notes, docs, show notes' },
  { id: 'csv', label: 'Markers CSV', ext: '.csv', desc: 'Timed markers — editors, Excel' },
  { id: 'fcpxml', label: 'Final Cut XML', ext: '.fcpxml', desc: 'Timeline markers for Final Cut Pro' }
]

export default function ExportModal({
  segments,
  options,
  defaultFormat,
  mediaName,
  onOptions,
  onExport,
  onClose
}: Props): React.JSX.Element {
  const [format, setFormat] = useState<ExportFormat>(defaultFormat)
  // Local text mirrors so a field can be edited/emptied freely; the numeric option is
  // only updated when it parses, and clamped on blur.
  const [charsText, setCharsText] = useState(String(options.maxCharsPerLine))
  const [linesText, setLinesText] = useState(String(options.maxLinesPerCaption))
  const timed = format === 'srt' || format === 'vtt'
  const showTimestampToggle = format === 'txt' || format === 'md'

  const preview = useMemo(() => {
    const slice = segments.slice(0, 3)
    const text = exportContent(format, slice, options, mediaName)
    return text.length > 900 ? text.slice(0, 900) + '\n…' : text
  }, [format, options, segments, mediaName])

  const set = (patch: Partial<ExportOptions>): void => onOptions({ ...options, ...patch })

  const editChars = (raw: string): void => {
    setCharsText(raw)
    const n = Number(raw)
    if (raw.trim() !== '' && Number.isFinite(n) && n > 0) set({ maxCharsPerLine: n })
  }
  const clampChars = (): void => {
    const n = Math.min(80, Math.max(12, Math.round(Number(charsText) || 42)))
    set({ maxCharsPerLine: n })
    setCharsText(String(n))
  }
  const editLines = (raw: string): void => {
    setLinesText(raw)
    const n = Number(raw)
    if (raw.trim() !== '' && Number.isFinite(n) && n > 0) set({ maxLinesPerCaption: n })
  }
  const clampLines = (): void => {
    const n = Math.min(4, Math.max(1, Math.round(Number(linesText) || 2)))
    set({ maxLinesPerCaption: n })
    setLinesText(String(n))
  }

  return (
    <Modal
      title="Export"
      subtitle={`${segments.length} segments · ${mediaName}`}
      onClose={onClose}
      width={720}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={() => onExport(format)} disabled={!segments.length}>
            Save {FORMATS.find((f) => f.id === format)?.ext}
          </button>
        </>
      }
    >
      <div className="export-grid">
        <div className="export-formats">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              className={`format-row${format === f.id ? ' format-row-on' : ''}`}
              onClick={() => setFormat(f.id)}
            >
              <span className="format-ext">{f.ext}</span>
              <span className="format-text">
                <span className="format-label">{f.label}</span>
                <span className="format-desc">{f.desc}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="export-options">
          {timed && (
            <div className="opt-block">
              <div className="opt-title">Subtitle layout</div>
              <label className="opt-row">
                <span>Max characters per line</span>
                <input
                  type="number"
                  min={12}
                  max={80}
                  value={charsText}
                  onChange={(e) => editChars(e.target.value)}
                  onBlur={clampChars}
                />
              </label>
              <label className="opt-row">
                <span>Max lines per caption</span>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={linesText}
                  onChange={(e) => editLines(e.target.value)}
                  onBlur={clampLines}
                />
              </label>
            </div>
          )}

          <div className="opt-block">
            <div className="opt-title">Include</div>
            {showTimestampToggle && (
              <label className="opt-check">
                <input
                  type="checkbox"
                  checked={options.includeTimestamps}
                  onChange={(e) => set({ includeTimestamps: e.target.checked })}
                />
                <span>Timestamps</span>
              </label>
            )}
            {format !== 'fcpxml' && (
              <label className="opt-check">
                <input
                  type="checkbox"
                  checked={options.includeSpeakers}
                  onChange={(e) => set({ includeSpeakers: e.target.checked })}
                />
                <span>Speaker labels (when present)</span>
              </label>
            )}
          </div>

          <div className="opt-block">
            <div className="opt-title">Preview</div>
            <pre className="export-preview">{preview || 'No segments yet.'}</pre>
          </div>
        </div>
      </div>
    </Modal>
  )
}
