import { useEffect, useMemo, useState } from 'react'
import type * as React from 'react'
import type { ModelInfo, ModelDownloadProgress } from '@shared/types'
import Modal from './Modal'

interface Props {
  models: ModelInfo[]
  selected: string
  progress: Record<string, number>
  onSelect: (key: string) => void
  onDownload: (key: string) => void
  onDelete: (key: string) => void
  onClose: () => void
  lastEvent: ModelDownloadProgress | null
}

const TIER_ORDER = ['Fastest', 'Balanced', 'Accurate', 'Studio']

export default function ModelsModal({
  models,
  selected,
  progress,
  onSelect,
  onDownload,
  onDelete,
  onClose,
  lastEvent
}: Props): React.JSX.Element {
  // A Set, not a single key: several models can be downloading at once, and finishing
  // one must not clear another's progress UI.
  const [busy, setBusy] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!lastEvent || !(lastEvent.done || lastEvent.error)) return
    setBusy((prev) => {
      if (!prev.has(lastEvent.key)) return prev
      const next = new Set(prev)
      next.delete(lastEvent.key)
      return next
    })
  }, [lastEvent])

  const grouped = useMemo(() => {
    const map = new Map<string, ModelInfo[]>()
    for (const tier of TIER_ORDER) map.set(tier, [])
    for (const m of models) {
      if (!map.has(m.tier)) map.set(m.tier, [])
      map.get(m.tier)!.push(m)
    }
    return [...map.entries()].filter(([, list]) => list.length)
  }, [models])

  const cachedCount = models.filter((m) => m.cached).length
  const totalMB = models.filter((m) => m.cached).reduce((a, m) => a + m.sizeMB, 0)

  return (
    <Modal
      title="Models"
      subtitle="Everything runs on your machine. Models download once, then work offline."
      onClose={onClose}
      width={640}
      footer={
        <div className="models-summary">
          <span>
            {cachedCount} of {models.length} downloaded · ~{totalMB} MB on disk
          </span>
          <span className="dim">Stored in your app data folder</span>
        </div>
      }
    >
      <div className="models-list">
        {grouped.map(([tier, list]) => (
          <div key={tier} className="models-group">
            <div className="models-group-title">{tier}</div>
            {list.map((m) => {
              const p = progress[m.key]
              // Busy is set the moment Download is clicked, before the first progress
              // event arrives — otherwise the button reappears and invites a second
              // (concurrent) download.
              const downloading = busy.has(m.key)
              const isSelected = m.key === selected
              return (
                <div key={m.key} className={`model-row${isSelected ? ' model-row-selected' : ''}`}>
                  <div className="model-radio">
                    <button
                      className={`radio${isSelected ? ' radio-on' : ''}`}
                      onClick={() => onSelect(m.key)}
                      disabled={!m.cached}
                      title={m.cached ? 'Use this model' : 'Download first'}
                    />
                  </div>
                  <div className="model-info">
                    <div className="model-name">
                      {m.label}
                      {m.multilingual && <span className="badge">multilingual</span>}
                      {m.timestamped && <span className="badge badge-alt">word timestamps</span>}
                    </div>
                    <div className="model-meta">
                      {m.sizeMB} MB{m.note ? ` · ${m.note}` : ''}
                    </div>
                    {downloading && (
                      <div className="model-progress">
                        <div className="model-progress-fill" style={{ width: `${p ?? 0}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="model-actions">
                    {m.cached ? (
                      <>
                        {isSelected ? (
                          <span className="chip chip-static">In use</span>
                        ) : (
                          <button className="chip" onClick={() => onSelect(m.key)}>
                            Use
                          </button>
                        )}
                        <button
                          className="chip"
                          disabled={downloading}
                          onClick={() => {
                            setBusy((prev) => new Set(prev).add(m.key))
                            onDownload(m.key)
                          }}
                          title="Download the files again — fixes a corrupted model"
                        >
                          Re-download
                        </button>
                        <button
                          className="chip chip-danger"
                          onClick={() => onDelete(m.key)}
                          title="Remove from disk"
                        >
                          Delete
                        </button>
                      </>
                    ) : downloading ? (
                      <span className="chip chip-static">{p != null ? `${p}%` : 'Starting…'}</span>
                    ) : (
                      <button
                        className="chip chip-accent"
                        onClick={() => {
                          setBusy((prev) => new Set(prev).add(m.key))
                          onDownload(m.key)
                        }}
                      >
                        Download
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </Modal>
  )
}
