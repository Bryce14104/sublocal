import type * as React from 'react'
import type { LicenseState, ModelInfo, OpenedMedia } from '@shared/types'

export const LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'auto', name: 'Automatic (English)' },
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
  { code: 'he', name: 'Hebrew' },
  { code: 'hi', name: 'Hindi' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'id', name: 'Indonesian' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'th', name: 'Thai' },
  { code: 'sv', name: 'Swedish' },
  { code: 'da', name: 'Danish' },
  { code: 'no', name: 'Norwegian' },
  { code: 'fi', name: 'Finnish' },
  { code: 'cs', name: 'Czech' },
  { code: 'el', name: 'Greek' },
  { code: 'ro', name: 'Romanian' },
  { code: 'hu', name: 'Hungarian' }
]

interface Props {
  media: OpenedMedia | null
  models: ModelInfo[]
  model: string
  language: string
  translate: boolean
  vocabulary: string
  styleKey: string
  busy: boolean
  license: LicenseState | null
  onOpenLicense: () => void
  onPickFile: () => void
  onOpenBatch: () => void
  onTranscribe: () => void
  onLanguage: (v: string) => void
  onTranslate: (v: boolean) => void
  onOpenVocabulary: () => void
  onStyle: (v: string) => void
  onCustomise: () => void
  onManageModels: () => void
}

export default function Toolbar({
  media,
  models,
  model,
  language,
  translate,
  vocabulary,
  styleKey,
  busy,
  license,
  onOpenLicense,
  onPickFile,
  onOpenBatch,
  onTranscribe,
  onLanguage,
  onTranslate,
  onOpenVocabulary,
  onStyle,
  onCustomise,
  onManageModels
}: Props): React.JSX.Element {
  const selectedModel = models.find((m) => m.key === model)
  // Before the model list has loaded, fall back to the key convention: the ".en"
  // variants are English-only, everything else is multilingual.
  const isMultilingual = selectedModel?.multilingual ?? !model.endsWith('.en')

  return (
    <header className="header">
      <div className="appbar">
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
          <button
            className={`license-chip${license?.licensed ? ' license-chip-on' : ''}${
              license && !license.licensed && license.trialMinutesLeft === 0 ? ' license-chip-warn' : ''
            }`}
            onClick={onOpenLicense}
            title={license?.licensed ? 'Licensed — click for details' : 'Free trial — click to buy or enter a key'}
          >
            {license?.licensed
              ? '✓ Licensed'
              : license
                ? `Trial · ${license.trialMinutesLeft} min left`
                : 'Licence'}
          </button>
          <button className="btn-ghost" onClick={onOpenBatch} disabled={busy}>
            Batch
          </button>
          <button className="btn-ghost" onClick={onPickFile} disabled={busy}>
            Open file
          </button>
          <button className="btn-primary" onClick={onTranscribe} disabled={!media || busy}>
            {busy ? 'Working…' : 'Transcribe'}
          </button>
        </div>
      </div>

      <div className="optionsbar">
        <div className="field">
          <span>Model</span>
          <div
            className={`model-current${selectedModel && !selectedModel.cached ? ' model-current-missing' : ''}`}
            title={selectedModel ? selectedModel.label : model}
          >
            {selectedModel ? selectedModel.label : model}
            {selectedModel && !selectedModel.cached ? ' — not downloaded' : ''}
          </div>
        </div>
        <button className="chip chip-accent" onClick={onManageModels} disabled={busy}>
          Manage models
        </button>

        <span className="opt-sep" />

        <label className="field">
          <span>Language</span>
          <select
            value={language}
            onChange={(e) => onLanguage(e.target.value)}
            disabled={busy || translate}
            title="Automatic transcribes as English. For other languages, pick the language the audio is in."
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} disabled={l.code !== 'auto' && !isMultilingual}>
                {l.name}
              </option>
            ))}
          </select>
        </label>

        <label
          className={`toggle${translate ? ' toggle-on' : ''}${isMultilingual ? '' : ' toggle-disabled'}`}
          title={
            isMultilingual
              ? 'Translate non-English speech into English text'
              : 'Pick a multilingual model to translate'
          }
        >
          <input
            type="checkbox"
            checked={translate}
            disabled={!isMultilingual || busy}
            onChange={(e) => onTranslate(e.target.checked)}
          />
          <span>Translate to English</span>
        </label>

        <button
          className={`chip${vocabulary.trim() ? ' chip-on' : ''}`}
          onClick={onOpenVocabulary}
          disabled={busy}
          title="Custom vocabulary / names / jargon"
        >
          Vocabulary{vocabulary.trim() ? ' •' : ''}
        </button>

        <span className="opt-sep" />

        <label className="field">
          <span>Captions</span>
          <select value={styleKey} onChange={(e) => onStyle(e.target.value)}>
            <option value="default">Default</option>
            <option value="bold">Bold yellow</option>
            <option value="clean">Clean (no box)</option>
            <option value="large">Large</option>
            <option value="social">Social (safe area)</option>
            <option value="custom">Custom…</option>
          </select>
        </label>
        <button
          className="chip"
          onClick={onCustomise}
          disabled={busy}
          title="Font, size, colour, opacity, position…"
        >
          Customise
        </button>
      </div>
    </header>
  )
}
