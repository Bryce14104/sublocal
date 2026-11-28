import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type * as React from 'react'
import type { OpenedMedia, TranscribeProgress, TranscriptSegment } from '@shared/types'
import Toolbar, { type ModelOption } from './components/Toolbar'
import MediaStage from './components/MediaStage'
import TranscriptEditor from './components/TranscriptEditor'
import ExportBar from './components/ExportBar'
import { toPlainText, toSrt, toVtt } from './lib/subtitles'

interface CaptionStyle {
  fontSize: number
  color: string
  bg: string
  boxed: boolean
}

const STYLES: Record<string, CaptionStyle> = {
  default: { fontSize: 28, color: '#ffffff', bg: 'rgba(0,0,0,0.72)', boxed: true },
  bold: { fontSize: 34, color: '#ffe14d', bg: 'rgba(0,0,0,0.82)', boxed: true },
  clean: { fontSize: 30, color: '#ffffff', bg: 'transparent', boxed: false },
  large: { fontSize: 40, color: '#ffffff', bg: 'rgba(0,0,0,0.72)', boxed: true }
}

interface Working {
  kind: 'transcribe' | 'burn'
  progress: number
  message: string
}

/** #RRGGBB -> ASS &H00BBGGRR */
function hexToAss(hex: string): string {
  const h = hex.replace('#', '')
  const r = h.slice(0, 2)
  const g = h.slice(2, 4)
  const b = h.slice(4, 6)
  return `&H00${b}${g}${r}`.toUpperCase()
}

/** rgba(r,g,b,a) -> ASS &HAABBGGRR (alpha inverted: 00 = opaque) */
function rgbaToAss(rgba: string): string {
  const m = /rgba?\(([^)]+)\)/.exec(rgba)
  if (!m) return '&H80000000'
  const parts = m[1].split(',').map((p) => parseFloat(p.trim()))
  const [r, g, b, a = 1] = parts
  const alpha = Math.round((1 - a) * 255)
    .toString(16)
    .padStart(2, '0')
  const to2 = (n: number): string => Math.round(n).toString(16).padStart(2, '0')
  return `&H${alpha}${to2(b)}${to2(g)}${to2(r)}`.toUpperCase()
}

function stripExt(name: string): string {
  return name.replace(/\.[^./\\]+$/, '')
}

export default function App(): React.JSX.Element {
  const [media, setMedia] = useState<OpenedMedia | null>(null)
  const [segments, setSegments] = useState<TranscriptSegment[]>([])
  const [models, setModels] = useState<ModelOption[]>([])
  const [model, setModel] = useState('base.en')
  const [language, setLanguage] = useState('auto')
  const [styleKey, setStyleKey] = useState('default')
  const [working, setWorking] = useState<Working | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [lastExport, setLastExport] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const idRef = useRef(1)

  const busy = working !== null
  const preview = STYLES[styleKey] ?? STYLES.default
  const isAudio = media ? /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(media.name) : false

  const flash = useCallback((text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice((n) => (n === text ? null : n)), 4500)
  }, [])

  useEffect(() => {
    void window.api.models().then((list) => {
      setModels(list)
      if (list.length && !list.some((m) => m.key === model)) setModel(list[0].key)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const activeId = useMemo(() => {
    if (!segments.length) return null
    const hit = segments.find((s) => currentTime >= s.start && currentTime <= s.end)
    if (hit) return hit.id
    // nearest preceding segment while in a gap
    let prev: TranscriptSegment | null = null
    for (const s of segments) {
      if (s.start <= currentTime) prev = s
      else break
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

  const pickFile = useCallback(async () => {
    const opened = await window.api.openMedia()
    if (opened) {
      setMedia(opened)
      setSegments([])
      setCurrentTime(0)
      setDuration(0)
      setLastExport(null)
    }
  }, [])

  // Drag & drop support (path resolved in the preload via webUtils).
  const onDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    try {
      const p = window.api.getPathForFile(file)
      if (!p) return
      setMedia({ path: p, url: `media://local/?p=${encodeURIComponent(p)}`, name: file.name })
      setSegments([])
      setCurrentTime(0)
      setDuration(0)
      setLastExport(null)
    } catch {
      flash('Could not read that file — use "Open file" instead.')
    }
  }, [flash])

  const transcribe = useCallback(async () => {
    if (!media) return
    setWorking({ kind: 'transcribe', progress: 0, message: 'Starting…' })
    try {
      const result = await window.api.transcribe({ path: media.path, model, language })
      idRef.current = 1
      const withIds = result.segments.map((s) => ({ ...s, id: idRef.current++ }))
      setSegments(withIds)
      if (result.duration) setDuration(result.duration)
      flash(`Transcribed ${withIds.length} segments.`)
    } catch (err) {
      flash(`Transcription failed: ${(err as Error).message ?? err}`)
    } finally {
      setWorking(null)
    }
  }, [media, model, language, flash])

  const updateSegment = useCallback((id: number, patch: Partial<TranscriptSegment>) => {
    setSegments((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s
        const next = { ...s, ...patch }
        if (next.end < next.start + 0.05) {
          if (patch.start != null) next.end = next.start + 0.5
          else next.start = Math.max(0, next.end - 0.5)
        }
        return next
      })
    )
  }, [])

  const splitSegment = useCallback((id: number, at: number) => {
    setSegments((prev) => {
      const idx = prev.findIndex((s) => s.id === id)
      if (idx === -1) return prev
      const seg = prev[idx]
      if (at <= seg.start + 0.05 || at >= seg.end - 0.05) return prev
      const words = seg.text.trim().split(/\s+/)
      const ratio = (at - seg.start) / (seg.end - seg.start)
      let cut = Math.round(words.length * ratio)
      cut = Math.max(1, Math.min(words.length - 1, cut))
      const first: TranscriptSegment = { ...seg, end: at, text: words.slice(0, cut).join(' ') }
      const second: TranscriptSegment = {
        id: idRef.current++,
        start: at,
        end: seg.end,
        text: words.slice(cut).join(' ')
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
        text: `${a.text.trim()} ${b.text.trim()}`.trim()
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

  const doExport = useCallback(
    async (kind: 'srt' | 'vtt' | 'txt') => {
      if (!media || !segments.length) return
      const content = kind === 'srt' ? toSrt(segments) : kind === 'vtt' ? toVtt(segments) : toPlainText(segments)
      const defaultName = `${stripExt(media.name)}.${kind}`
      const saved = await window.api.saveSubtitles({ defaultName, content, extension: kind })
      if (saved) {
        setLastExport(saved)
        flash(`Saved ${saved.split(/[\\/]/).pop()}`)
      }
    },
    [media, segments, flash]
  )

  const burnIn = useCallback(async () => {
    if (!media) return
    const style = STYLES[styleKey] ?? STYLES.default
    setWorking({ kind: 'burn', progress: 0, message: 'Starting render…' })
    try {
      const saved = await window.api.burnIn({
        videoPath: media.path,
        srt: toSrt(segments),
        defaultName: `${stripExt(media.name)}-subtitled.mp4`,
        style: {
          fontName: 'Arial',
          fontSize: style.fontSize,
          primaryColor: hexToAss(style.color),
          marginV: 40,
          bold: styleKey === 'bold',
          boxed: style.boxed,
          outline: style.boxed ? 0 : 2,
          backColor: style.boxed ? rgbaToAss(style.bg) : undefined
        }
      })
      if (saved) {
        flash(`Video saved: ${saved.split(/[\\/]/).pop()}`)
        void window.api.revealInFolder(saved)
      }
    } catch (err) {
      flash(`Burn-in failed: ${(err as Error).message ?? err}`)
    } finally {
      setWorking(null)
    }
  }, [media, segments, styleKey, flash])

  // Space toggles playback, arrows seek — but not while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const el = videoRef.current
      if (!el) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (el.paused) void el.play()
        else el.pause()
      } else if (e.code === 'ArrowRight') {
        e.preventDefault()
        el.currentTime = Math.min(el.duration || Infinity, el.currentTime + 5)
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault()
        el.currentTime = Math.max(0, el.currentTime - 5)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <Toolbar
        media={media}
        models={models}
        model={model}
        language={language}
        styleKey={styleKey}
        busy={busy}
        onPickFile={pickFile}
        onTranscribe={transcribe}
        onModel={setModel}
        onLanguage={setLanguage}
        onStyle={setStyleKey}
      />

      <main className="workspace">
        <MediaStage
          media={media}
          videoRef={videoRef}
          currentTime={currentTime}
          duration={duration}
          segments={segments}
          activeId={activeId}
          preview={preview}
          onTimeUpdate={setCurrentTime}
          onDurationChange={setDuration}
          onPickFile={pickFile}
        />

        <div className="side">
          <ExportBar
            segmentCount={segments.length}
            busy={busy}
            canBurn={!isAudio}
            lastExport={lastExport}
            onExport={doExport}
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
          />
        </div>
      </main>

      {working && (
        <div
          className={`statusbar statusbar-${working.kind}${
            working.progress <= 0 ? ' statusbar-indeterminate' : ''
          }`}
        >
          <span className="status-msg">{working.message}</span>
          <div className="status-track">
            <div className="status-fill" style={{ width: `${Math.max(2, working.progress)}%` }} />
          </div>
          <span className="status-pct">{working.progress <= 0 ? '…' : `${Math.round(working.progress)}%`}</span>
        </div>
      )}

      {notice && <div className="toast">{notice}</div>}
    </div>
  )
}