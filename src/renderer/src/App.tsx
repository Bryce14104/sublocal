import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type * as React from 'react'
import type {
  ExportFormat,
  ExportOptions,
  LicenseConfig,
  LicenseState,
  ModelDownloadProgress,
  ModelInfo,
  OpenedMedia,
  TranscribeProgress,
  TranscriptSegment
} from '@shared/types'
import { DEFAULT_EXPORT_OPTIONS, exportContent } from '@shared/format'
import { applyVocabulary } from '@shared/vocabulary'
import { CAPTION_STYLES, DEFAULT_CAPTION_STYLE, rgba, type CaptionStyle } from './captionStyles'
import Toolbar from './components/Toolbar'
import MediaStage from './components/MediaStage'
import TranscriptEditor from './components/TranscriptEditor'
import ExportBar from './components/ExportBar'
import ModelsModal from './components/ModelsModal'
import VocabularyModal from './components/VocabularyModal'
import ExportModal from './components/ExportModal'
import BatchModal from './components/BatchModal'
import LicenseModal from './components/LicenseModal'
import CaptionStyleModal from './components/CaptionStyleModal'

interface Working {
  kind: 'transcribe' | 'burn'
  progress: number
  message: string
}

const LS = 'sublocal.'
function loadSetting<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(LS + key)
    return v == null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}

function stripExt(name: string): string {
  return name.replace(/\.[^./\\]+$/, '')
}

export default function App(): React.JSX.Element {
  const [media, setMedia] = useState<OpenedMedia | null>(null)
  const [segments, setSegments] = useState<TranscriptSegment[]>([])
  const [wordLevel, setWordLevel] = useState(false)

  const [models, setModels] = useState<ModelInfo[]>([])
  const [model, setModel] = useState(() => loadSetting('model', 'base.en'))
  const [language, setLanguage] = useState(() => loadSetting('language', 'auto'))
  const [translate, setTranslate] = useState(() => loadSetting('translate', false))
  const [vocabulary, setVocabulary] = useState(() => loadSetting('vocabulary', ''))
  const [styleKey, setStyleKey] = useState(() => loadSetting('styleKey', 'default'))
  const [exportOptions, setExportOptions] = useState<ExportOptions>(() => ({
    ...DEFAULT_EXPORT_OPTIONS,
    ...loadSetting<Partial<ExportOptions>>('exportOptions', {})
  }))

  const [working, setWorking] = useState<Working | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [lastExport, setLastExport] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playbackRate, setPlaybackRate] = useState(1)

  const [showModels, setShowModels] = useState(false)
  const [showVocabulary, setShowVocabulary] = useState(false)
  const [showExport, setShowExport] = useState(false)
  const [showBatch, setShowBatch] = useState(false)
  const [showFind, setShowFind] = useState(false)
  const [showLicense, setShowLicense] = useState(false)
  const [showCaptions, setShowCaptions] = useState(false)
  const [license, setLicense] = useState<LicenseState | null>(null)
  const [licenseCfg, setLicenseCfg] = useState<LicenseConfig | null>(null)
  const [batchFiles, setBatchFiles] = useState<OpenedMedia[] | null>(null)
  const [modelProgress, setModelProgress] = useState<Record<string, number>>({})
  const [modelEvent, setModelEvent] = useState<ModelDownloadProgress | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const idRef = useRef(1)
  // Latest media/model, so an async result can tell whether the thing it was
  // computed for is still on screen when it resolves.
  const mediaRef = useRef<OpenedMedia | null>(null)
  const modelRef = useRef(model)
  const flashTimer = useRef<number | null>(null)
  const busy = working !== null
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(
    () => loadSetting<CaptionStyle | null>('captionStyle', null) ?? (CAPTION_STYLES[styleKey] ?? DEFAULT_CAPTION_STYLE)
  )
  const isAudio = media ? /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(media.name) : false

  const flash = useCallback((text: string) => {
    setNotice(text)
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setNotice((n) => (n === text ? null : n)), 5000)
  }, [])

  /** Pick one of the built-in caption presets. */
  const chooseStyle = useCallback((key: string) => {
    setStyleKey(key)
    const preset = CAPTION_STYLES[key]
    if (preset) setCaptionStyle(preset)
  }, [])

  /** Edit the live caption style (any change makes it "Custom"). */
  const patchCaptionStyle = useCallback((patch: Partial<CaptionStyle>) => {
    setCaptionStyle((prev) => ({ ...prev, ...patch }))
    setStyleKey('custom')
  }, [])

  useEffect(() => {
    modelRef.current = model
  }, [model])

  useEffect(
    () => () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current)
    },
    []
  )

  // --- persistence ---
  useEffect(() => {
    localStorage.setItem(LS + 'model', JSON.stringify(model))
    localStorage.setItem(LS + 'language', JSON.stringify(language))
    localStorage.setItem(LS + 'translate', JSON.stringify(translate))
    localStorage.setItem(LS + 'vocabulary', JSON.stringify(vocabulary))
    localStorage.setItem(LS + 'styleKey', JSON.stringify(styleKey))
    localStorage.setItem(LS + 'captionStyle', JSON.stringify(captionStyle))
    localStorage.setItem(LS + 'exportOptions', JSON.stringify(exportOptions))
  }, [model, language, translate, vocabulary, styleKey, captionStyle, exportOptions])

  const refreshModels = useCallback(async () => {
    const list = await window.api.models()
    setModels(list)
    return list
  }, [])

  useEffect(() => {
    const initialModel = model
    void refreshModels()
      .then((list) => {
        // Only auto-pick a cached model if the user hasn't already chosen one while
        // the model list was loading.
        if (modelRef.current !== initialModel || !list.length) return
        if (!list.some((m) => m.key === model)) {
          // The saved model no longer exists (e.g. a tier was removed) — fall back to
          // a cached model, else the default.
          const next = list.find((m) => m.cached) ?? list.find((m) => m.key === 'base.en') ?? list[0]
          if (next) setModel(next.key)
        } else if (!list.some((m) => m.key === model && m.cached)) {
          const firstCached = list.find((m) => m.cached)
          if (firstCached) setModel(firstCached.key)
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Licence: load local state and config, then quietly re-check any provider licence in
  // the background. Sequenced so the (possibly networked) refresh always wins over the
  // local read rather than racing it.
  useEffect(() => {
    void Promise.all([window.api.licenseState(), window.api.licenseConfig()])
      .then(([state, cfg]) => {
        setLicense(state)
        setLicenseCfg(cfg)
        return window.api.refreshLicense()
      })
      .then(setLicense)
      .catch(() => {})
  }, [])

  useEffect(() => {
    const off = window.api.onTranscribeProgress((p: TranscribeProgress) => {
      setWorking({ kind: 'transcribe', progress: p.progress ?? 0, message: p.message ?? 'Working…' })
    })
    return off
  }, [])

  useEffect(() => {
    const off = window.api.onBurnProgress((p) => {
      setWorking({ kind: 'burn', progress: p.progress, message: p.message })
    })
    return off
  }, [])

  useEffect(() => {
    const off = window.api.onModelProgress((p) => {
      setModelEvent(p)
      setModelProgress((prev) => ({ ...prev, [p.key]: p.progress }))
      if (p.done || p.error) {
        void refreshModels().catch(() => {})
        flash(p.error ? `Download failed: ${p.error}` : 'Model downloaded')
      }
    })
    return off
  }, [refreshModels, flash])

  const activeId = useMemo(() => {
    if (!segments.length) return null
    const hit = segments.find((s) => currentTime >= s.start && currentTime <= s.end)
    if (hit) return hit.id
    // Don't assume the list is sorted — manual timing edits can reorder it, and an
    // early break would then stop before the real preceding segment.
    let prev: TranscriptSegment | null = null
    for (const s of segments) {
      if (s.start <= currentTime && (prev === null || s.start >= prev.start)) prev = s
    }
    return prev?.id ?? null
  }, [segments, currentTime])

  const seek = useCallback((seconds: number) => {
    const el = videoRef.current
    if (el) {
      el.currentTime = Math.max(0, seconds)
      setCurrentTime(el.currentTime)
    } else {
      setCurrentTime(Math.max(0, seconds))
    }
  }, [])

  const loadMedia = useCallback((opened: OpenedMedia) => {
    mediaRef.current = opened
    setMedia(opened)
    setSegments([])
    setWordLevel(false)
    setCurrentTime(0)
    setDuration(0)
    setLastExport(null)
  }, [])

  const pickFile = useCallback(async () => {
    if (busy) return
    try {
      const opened = await window.api.openMedia()
      if (opened) loadMedia(opened)
    } catch (err) {
      flash(`Could not open the file picker: ${(err as Error).message ?? err}`)
    }
  }, [busy, loadMedia, flash])

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      const files = Array.from(e.dataTransfer.files ?? [])
      if (!files.length) return
      // Swapping the loaded file mid-job would let the running transcription's result
      // land on the wrong media, so wait until it finishes.
      if (busy) {
        flash('Finish or cancel the current job before opening another file.')
        return
      }
      const opened: OpenedMedia[] = []
      for (const f of files) {
        let p = ''
        try {
          p = window.api.getPathForFile(f)
        } catch {
          /* ignore */
        }
        if (!p) continue
        try {
          opened.push(...(await window.api.scanMedia(p)))
        } catch {
          /* skip anything we can't read */
        }
      }
      if (!opened.length) {
        flash('No media files found in what you dropped.')
        return
      }
      if (opened.length === 1) loadMedia(opened[0])
      else {
        setBatchFiles(opened)
        setShowBatch(true)
      }
    },
    [busy, loadMedia, flash]
  )

  const transcribe = useCallback(async () => {
    if (!media) return
    if (license && !license.canTranscribe) {
      setShowLicense(true)
      flash('Your free trial minutes are used up — enter a licence key to keep transcribing.')
      return
    }
    const selected = models.find((m) => m.key === model)
    if (selected && !selected.cached) {
      flash(`Downloading ${selected.label}… this happens once.`)
    }
    const target = media.path
    setWorking({ kind: 'transcribe', progress: 0, message: 'Starting…' })
    try {
      const result = await window.api.transcribe({
        path: target,
        model,
        language: translate ? 'auto' : language,
        translate,
        vocabulary
      })
      // If the user opened something else while this ran, don't paint the old
      // transcript over the new file.
      if (mediaRef.current?.path !== target) return
      idRef.current = 1
      setSegments(result.segments.map((s) => ({ ...s, id: idRef.current++ })))
      setWordLevel(result.wordLevel)
      if (result.duration) setDuration(result.duration)
      const fixes = result.corrections ? ` · ${result.corrections} vocabulary fix${result.corrections === 1 ? '' : 'es'}` : ''
      flash(`Transcribed ${result.segments.length} segments${result.wordLevel ? ' (word-level timings)' : ''}${fixes}.`)
    } catch (err) {
      const msg = (err as Error).message ?? String(err)
      if (msg.includes('TRIAL_EXHAUSTED')) {
        setShowLicense(true)
        flash('Free trial minutes are used up.')
      } else {
        flash(`Transcription failed: ${msg}`)
      }
    } finally {
      setWorking(null)
      void window.api.licenseState().then(setLicense).catch(() => {})
    }
  }, [media, model, language, translate, vocabulary, models, flash, license])

  const updateSegment = useCallback((id: number, patch: Partial<TranscriptSegment>) => {
    setSegments((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s
        const next = { ...s, ...patch }
        if (patch.text != null) next.words = undefined
        if (next.end < next.start + 0.05) {
          if (patch.start != null) next.end = next.start + 0.5
          else next.start = Math.max(0, next.end - 0.5)
        }
        return next
      })
    )
  }, [])

  const splitSegment = useCallback((id: number, at: number) => {
    // Allocate the new id outside the updater: state updaters must stay pure, and
    // React may run them more than once (StrictMode / replay).
    const newId = idRef.current++
    setSegments((prev) => {
      const idx = prev.findIndex((s) => s.id === id)
      if (idx === -1) return prev
      const seg = prev[idx]
      if (at <= seg.start + 0.05 || at >= seg.end - 0.05) return prev
      const words = seg.text.trim().split(/\s+/).filter(Boolean)
      // A single word can't be split without leaving an empty half.
      if (words.length < 2) return prev
      const ratio = (at - seg.start) / (seg.end - seg.start)
      let cut = Math.round(words.length * ratio)
      cut = Math.max(1, Math.min(words.length - 1, cut))
      const first: TranscriptSegment = { ...seg, end: at, text: words.slice(0, cut).join(' '), words: undefined }
      const second: TranscriptSegment = {
        id: newId,
        start: at,
        end: seg.end,
        text: words.slice(cut).join(' '),
        speaker: seg.speaker
      }
      const out = [...prev]
      out.splice(idx, 1, first, second)
      return out
    })
  }, [])

  const mergeSegment = useCallback((id: number) => {
    setSegments((prev) => {
      const idx = prev.findIndex((s) => s.id === id)
      if (idx === -1 || idx >= prev.length - 1) return prev
      const a = prev[idx]
      const b = prev[idx + 1]
      const merged: TranscriptSegment = {
        ...a,
        end: Math.max(a.end, b.end),
        text: `${a.text.trim()} ${b.text.trim()}`.trim(),
        words: a.words && b.words ? [...a.words, ...b.words] : undefined
      }
      const out = [...prev]
      out.splice(idx, 2, merged)
      return out
    })
  }, [])

  const deleteSegment = useCallback((id: number) => {
    setSegments((prev) => prev.filter((s) => s.id !== id))
  }, [])

  const shiftAll = useCallback((delta: number) => {
    setSegments((prev) =>
      prev.map((s) => {
        const start = Math.max(0, s.start + delta)
        const end = Math.max(start + 0.05, s.end + delta)
        return { ...s, start, end }
      })
    )
  }, [])

  const replaceAll = useCallback(
    (find: string, replace: string, matchCase: boolean): number => {
      if (!find) return 0
      const flags = matchCase ? 'g' : 'gi'
      const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
      // Treat the replacement as literal text, otherwise $&, $1, $` etc. are magic.
      const literal = replace.split('$').join('$$')
      let count = 0
      const next = segments.map((s) => {
        const matches = s.text.match(re)
        if (!matches) return s
        count += matches.length
        return { ...s, text: s.text.replace(re, literal), words: undefined }
      })
      if (count) setSegments(next)
      return count
    },
    [segments]
  )

  const applyVocabNow = useCallback(
    (text: string): number => {
      const res = applyVocabulary(segments, text)
      if (res.corrections) setSegments(res.segments)
      return res.corrections
    },
    [segments]
  )

  const doExport = useCallback(
    async (format: ExportFormat) => {
      if (!media || !segments.length) return
      try {
        const content = exportContent(format, segments, exportOptions, stripExt(media.name))
        const saved = await window.api.saveFile({
          defaultName: `${stripExt(media.name)}.${format}`,
          content,
          extension: format
        })
        if (saved) {
          setLastExport(saved)
          setShowExport(false)
          flash(`Saved ${saved.split(/[\\/]/).pop()}`)
        }
      } catch (err) {
        flash(`Export failed: ${(err as Error).message ?? err}`)
      }
    },
    [media, segments, exportOptions, flash]
  )

  const burnIn = useCallback(async () => {
    if (!media) return
    const style = captionStyle
    setWorking({ kind: 'burn', progress: 0, message: 'Starting render…' })
    try {
      const saved = await window.api.burnIn({
        videoPath: media.path,
        // Mirror the in-app preview exactly: one caption per segment, wrapped to the
        // video's width by libass (see buildAss), instead of pre-wrapping by a character
        // count — which ran off the edges on portrait clips.
        captions: segments.map((s) => ({ start: s.start, end: s.end, lines: [s.text], speaker: s.speaker })),
        includeSpeakers: exportOptions.includeSpeakers,
        defaultName: `${stripExt(media.name)}-subtitled.mp4`,
        style: {
          fontName: style.fontName,
          sizeFraction: style.sizeFraction,
          textColor: rgba(style.textColor, style.textOpacity),
          boxed: style.boxed,
          boxColor: rgba(style.boxColor, style.boxOpacity),
          outlinePx: style.outlinePx,
          bold: style.bold,
          marginFraction: style.marginFraction,
          alignment: style.alignment
        }
      })
      if (saved) {
        flash(`Video saved: ${saved.split(/[\\/]/).pop()}`)
        void window.api.revealInFolder(saved).catch(() => {})
      }
    } catch (err) {
      flash(`Burn-in failed: ${(err as Error).message ?? err}`)
    } finally {
      setWorking(null)
    }
  }, [media, segments, captionStyle, exportOptions, flash])

  const activateLicense = useCallback(
    async (key: string): Promise<string | null> => {
      try {
        const res = await window.api.activateLicense(key)
        setLicense(res.state)
        if (res.ok) flash('Licence activated — thank you!')
        return res.ok ? null : (res.error ?? 'Activation failed.')
      } catch (err) {
        return `Activation failed: ${(err as Error).message ?? err}`
      }
    },
    [flash]
  )

  const deactivateLicense = useCallback(async () => {
    try {
      setLicense(await window.api.deactivateLicense())
      flash('Licence deactivated on this device.')
    } catch (err) {
      flash(`Could not deactivate: ${(err as Error).message ?? err}`)
    }
  }, [flash])

  // Keyboard shortcuts: space, ←/→ (3s), [ ] (speed), Cmd/Ctrl+F (find).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))
        return
      const el = videoRef.current
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setShowFind((v) => !v)
        return
      }
      if (!el) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (el.paused) void el.play()
        else el.pause()
      } else if (e.code === 'ArrowRight') {
        e.preventDefault()
        el.currentTime = Math.min(el.duration || Infinity, el.currentTime + 3)
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault()
        el.currentTime = Math.max(0, el.currentTime - 3)
      } else if (e.key === '[') {
        setPlaybackRate((r) => Math.max(0.5, Math.round((r - 0.25) * 100) / 100))
      } else if (e.key === ']') {
        setPlaybackRate((r) => Math.min(2, Math.round((r + 0.25) * 100) / 100))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <Toolbar
        media={media}
        models={models}
        model={model}
        language={language}
        translate={translate}
        vocabulary={vocabulary}
        styleKey={styleKey}
        busy={busy}
        license={license}
        onOpenLicense={() => setShowLicense(true)}
        onPickFile={pickFile}
        onOpenBatch={() => {
          setBatchFiles(null)
          setShowBatch(true)
        }}
        onTranscribe={transcribe}
        onLanguage={setLanguage}
        onTranslate={setTranslate}
        onOpenVocabulary={() => setShowVocabulary(true)}
        onStyle={chooseStyle}
        onCustomise={() => setShowCaptions(true)}
        onManageModels={() => setShowModels(true)}
      />

      <main className="workspace">
        <MediaStage
          media={media}
          videoRef={videoRef}
          currentTime={currentTime}
          duration={duration}
          segments={segments}
          activeId={activeId}
          style={captionStyle}
          playbackRate={playbackRate}
          onTimeUpdate={setCurrentTime}
          onDurationChange={setDuration}
          onPlaybackRate={setPlaybackRate}
          onPickFile={pickFile}
        />

        <div className="side">
          <ExportBar
            segmentCount={segments.length}
            busy={busy}
            canBurn={!isAudio}
            lastExport={lastExport}
            onOpenExport={() => setShowExport(true)}
            onBurnIn={burnIn}
          />
          <TranscriptEditor
            segments={segments}
            activeId={activeId}
            currentTime={currentTime}
            onSeek={seek}
            onChange={updateSegment}
            onSplit={splitSegment}
            onMerge={mergeSegment}
            onDelete={deleteSegment}
            onShiftAll={shiftAll}
            onReplaceAll={replaceAll}
            showFind={showFind}
            onToggleFind={() => setShowFind((v) => !v)}
          />
        </div>
      </main>

      {working && (
        <div
          className={`statusbar statusbar-${working.kind}${working.progress <= 0 ? ' statusbar-indeterminate' : ''}`}
        >
          <span className="status-msg">{working.message}</span>
          <div className="status-track">
            <div className="status-fill" style={{ width: `${Math.max(2, working.progress)}%` }} />
          </div>
          <span className="status-pct">{working.progress <= 0 ? '…' : `${Math.round(working.progress)}%`}</span>
        </div>
      )}

      {wordLevel && segments.length > 0 && (
        <div className="hintbar dim">Word-level timings active — the caption follows the audio word by word.</div>
      )}

      {notice && <div className="toast">{notice}</div>}

      {showModels && (
        <ModelsModal
          models={models}
          selected={model}
          progress={modelProgress}
          lastEvent={modelEvent}
          onSelect={(k) => setModel(k)}
          onDownload={(k) => {
            // Reset any stale progress so a re-download doesn't flash "100%".
            setModelProgress((prev) => ({ ...prev, [k]: 0 }))
            void window.api
              .downloadModel(k)
              .then(setModels)
              .catch((e) => flash(`Download failed: ${e?.message ?? e}`))
          }}
          onDelete={(k) => {
            void window.api
              .deleteModel(k)
              .then((list) => {
                setModels(list)
                if (k === model) {
                  const firstCached = list.find((m) => m.cached)
                  if (firstCached) setModel(firstCached.key)
                }
              })
              .catch((e) => flash(`Could not delete the model: ${(e as Error).message ?? e}`))
          }}
          onClose={() => setShowModels(false)}
        />
      )}

      {showVocabulary && (
        <VocabularyModal
          value={vocabulary}
          hasSegments={segments.length > 0}
          onSave={setVocabulary}
          onApply={applyVocabNow}
          onClose={() => setShowVocabulary(false)}
        />
      )}

      {showExport && media && (
        <ExportModal
          segments={segments}
          options={exportOptions}
          defaultFormat="srt"
          mediaName={stripExt(media.name)}
          onOptions={setExportOptions}
          onExport={doExport}
          onClose={() => setShowExport(false)}
        />
      )}

      {showCaptions && (
        <CaptionStyleModal
          style={captionStyle}
          styleKey={styleKey}
          onChange={patchCaptionStyle}
          onPreset={chooseStyle}
          onClose={() => setShowCaptions(false)}
        />
      )}

      {showLicense && license && (
        <LicenseModal
          state={license}
          config={licenseCfg}
          onClose={() => setShowLicense(false)}
          onActivate={activateLicense}
          onDeactivate={deactivateLicense}
          onBuy={(plan) => {
            void window.api.openCheckout(plan).catch(() => {})
          }}
        />
      )}

      {showBatch && (
        <BatchModal
          models={models}
          model={model}
          language={language}
          translate={translate}
          vocabulary={vocabulary}
          exportOptions={exportOptions}
          initialFiles={batchFiles ?? undefined}
          onClose={() => {
            setShowBatch(false)
            setBatchFiles(null)
          }}
        />
      )}
    </div>
  )
}
