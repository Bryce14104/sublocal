import type * as React from 'react'
import type { OpenedMedia } from '@shared/types'

export interface ModelOption {
  key: string
  label: string
  sizeMB: number
  multilingual: boolean
}

export const LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'auto', name: 'Auto-detect' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'nl', name: 'Dutch' },
  { code: 'pl', name: 'Polish' },
  { code: 'ru', name: 'Russian' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'tr', name: 'Turkish' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hi', name: 'Hindi' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'id', name: 'Indonesian' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'sv', name: 'Swedish' },
  { code: 'da', name: 'Danish' },
  { code: 'fi', name: 'Finnish' }
]

interface Props {
  media: OpenedMedia | null
  models: ModelOption[]
  model: string
  language: string
  styleKey: string
  busy: boolean
  onPickFile: () => void
  onTranscribe: () => void
  onModel: (v: string) => void
  onLanguage: (v: string) => void
  onStyle: (v: string) => void
}

export default function Toolbar({
  media,
  models,
  model,
  language,
  styleKey,
  busy,
  onPickFile,
  onTranscribe,
  onModel,
  onLanguage,
  onStyle
}: Props): React.JSX.Element {
  const selectedModel = models.find((m) => m.key === model)
  const isMultilingual = selectedModel?.multilingual ?? true

  return (
    <header className="appbar">
      <div className="brand">
        <div className="logo">◒</div>
        <div className="brand-text">
          <div className="brand-name">SubLocal</div>
          <div className="brand-sub">Local transcription &amp; subtitles</div>
        </div>
      </div>

      <div className="appbar-center">
        {media ? (
          <div className="file-pill" title={media.path}>
            <span className="file-dot" />
            <span className="file-name">{media.name}</span>
          </div>
        ) : (
          <span className="dim">No file selected</span>
        )}
      </div>

      <div className="appbar-actions">
        <label className="field">
          <span>Model</span>
          <select value={model} onChange={(e) => onModel(e.target.value)} disabled={busy}>
            {models.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label} · {m.sizeMB} MB
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Language</span>
          <select value={language} onChange={(e) => onLanguage(e.target.value)} disabled={busy}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} disabled={l.code !== 'auto' && !isMultilingual}>
                {l.name}
                {l.code !== 'auto' && !isMultilingual ? ' (multilingual model)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Captions</span>
          <select value={styleKey} onChange={(e) => onStyle(e.target.value)}>
            <option value="default">Default</option>
            <option value="bold">Bold yellow</option>
            <option value="clean">Clean (no box)</option>
            <option value="large">Large</option>
          </select>
        </label>

        <button className="btn-ghost" onClick={onPickFile} disabled={busy}>
          Open file
        </button>
        <button className="btn-primary" onClick={onTranscribe} disabled={!media || busy}>
          {busy ? 'Working…' : 'Transcribe'}
        </button>
      </div>
    </header>
  )
}