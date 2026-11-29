import { useEffect, useRef, useState } from 'react'
import type * as React from 'react'
import type { BatchItemProgress, ExportFormat, ExportOptions, ModelInfo, OpenedMedia } from '@shared/types'
import Modal from './Modal'

interface Props {
  models: ModelInfo[]
  model: string
  language: string
  translate: boolean
  vocabulary: string
  exportOptions: ExportOptions
  initialFiles?: OpenedMedia[]
  onClose: () => void
}

const BATCH_FORMATS: Array<{ id: Exclude<ExportFormat, 'csv' | 'fcpxml'>; label: string }> = [
  { id: 'srt', label: '.srt' },
  { id: 'vtt', label: '.vtt' },
  { id: 'txt', label: '.txt' },
  { id: 'md', label: '.md' }
]

export default function BatchModal({
  models,
  model,
  language,
  translate,
  vocabulary,
  exportOptions,
  initialFiles,
  onClose
}: Props): React.JSX.Element {
  const [files, setFiles] = useState<OpenedMedia[]>(initialFiles ?? [])
  const [outputDir, setOutputDir] = useState<string | null>(null)
  const [format, setFormat] = useState<Exclude<ExportFormat, 'csv' | 'fcpxml'>>('srt')
  const [items, setItems] = useState<Record<string, BatchItemProgress>>({})
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)
  const orderRef = useRef<string[]>([])

  useEffect(() => {
    const off = window.api.onBatchProgress((p) => {
      setItems((prev) => ({ ...prev, [p.path]: p }))
      if (!orderRef.current.includes(p.path)) orderRef.current.push(p.path)
    })
    return off
  }, [])

  const addFiles = async (): Promise<void> => {
    const opened = await window.api.openMediaMulti()
    if (opened.length) {
      setFiles((prev) => {
        const seen = new Set(prev.map((f) => f.path))
        return [...prev, ...opened.filter((o) => !seen.has(o.path))]
      })
    }
  }

  const addFolder = async (): Promise<void> => {
    const dir = await window.api.pickDirectory('Choose a folder of videos')
    if (!dir) return
    const found = await window.api.scanMedia(dir)
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => f.path))
      return [...prev, ...found.filter((o) => !seen.has(o.path))]
    })
  }

  const chooseOutput = async (): Promise<void> => {
    const dir = await window.api.pickDirectory('Choose an output folder')
    if (dir) setOutputDir(dir)
  }

  const start = async (): Promise<void> => {
    if (!files.length || !outputDir) return
    setRunning(true)
    setItems({})
    setRunError(null)
    orderRef.current = []
    try {
      await window.api.runBatch({
        files: files.map((f) => f.path),
        model,
        language,
        translate,
        vocabulary,
        outputDir,
        format,
        options: exportOptions
      })
    } catch (err) {
      const msg = (err as Error).message ?? String(err)
      setRunError(
        msg.includes('TRIAL_EXHAUSTED')
          ? 'Your free trial minutes are used up. Enter a licence key to keep transcribing.'
          : `Batch failed: ${msg}`
      )
    } finally {
      setRunning(false)
    }
  }

  const cancel = async (): Promise<void> => {
    await window.api.cancelBatch()
  }

  const done = Object.values(items).filter((i) => i.status === 'done').length
  const errors = Object.values(items).filter((i) => i.status === 'error').length
  const modelLabel = models.find((m) => m.key === model)?.label ?? model

  return (
    <Modal
      title="Batch queue"
      subtitle="Transcribe many files in one go — perfect for an overnight run."
      onClose={running ? () => {} : onClose}
      width={760}
      footer={
        <>
          <span className="dim">
            {files.length} file{files.length === 1 ? '' : 's'}
            {Object.keys(items).length ? ` · ${done} done${errors ? `, ${errors} failed` : ''}` : ''}
          </span>
          <div className="modal-foot-actions">
            {running ? (
              <button className="btn-ghost" onClick={cancel}>
                Stop
              </button>
            ) : (
              <button className="btn-ghost" onClick={onClose}>
                Close
              </button>
            )}
            <button className="btn-primary" onClick={start} disabled={running || !files.length || !outputDir}>
              {running ? 'Working…' : 'Start batch'}
            </button>
          </div>
        </>
      }
    >
      <div className="batch-controls">
        <div className="batch-row">
          <button className="btn-ghost" onClick={addFiles} disabled={running}>
            Add files
          </button>
          <button className="btn-ghost" onClick={addFolder} disabled={running}>
            Add folder
          </button>
          <button className="chip" onClick={() => setFiles([])} disabled={running || !files.length}>
            Clear
          </button>
          <div className="batch-spacer" />
          <label className="field-inline">
            <span>Output</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as Exclude<ExportFormat, 'csv' | 'fcpxml'>)}
              disabled={running}
            >
              {BATCH_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="batch-row">
          <button className="chip chip-accent" onClick={chooseOutput} disabled={running}>
            Choose output folder
          </button>
          <span className="batch-dir dim" title={outputDir ?? ''}>
            {outputDir ?? 'No output folder chosen'}
          </span>
        </div>

        <div className="batch-note dim">
          Model: <strong>{modelLabel}</strong> · Language: {language} ·{' '}
          {translate ? 'translate to English' : 'transcribe as spoken'}
          {vocabulary.trim() ? ' · custom vocabulary on' : ''}
        </div>
        {runError && <div className="license-error">{runError}</div>}
      </div>

      <div className="batch-list">
        {!files.length && <div className="rows-empty">Add files or a folder to build your queue.</div>}
        {files.map((f) => {
          const item = items[f.path]
          return (
            <div key={f.path} className="batch-item">
              <span className={`batch-dot batch-dot-${item?.status ?? 'pending'}`} />
              <span className="batch-name" title={f.path}>
                {f.name}
              </span>
              <span className="batch-status">
                {item?.status === 'done'
                  ? 'Done'
                  : item?.status === 'error'
                    ? item.error ?? 'Error'
                    : item?.status === 'exporting'
                      ? 'Writing…'
                      : item?.status === 'transcribing'
                        ? `${item.progress}%`
                        : 'Queued'}
              </span>
              {item?.status === 'transcribing' && (
                <span className="batch-mini-track">
                  <span className="batch-mini-fill" style={{ width: `${item.progress}%` }} />
                </span>
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
