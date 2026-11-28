import { useCallback, useEffect, useRef, useState } from 'react'
import type * as React from 'react'
import type { OpenedMedia, TranscriptSegment } from '@shared/types'
import { formatClock } from '@shared/format'

interface Props {
  media: OpenedMedia | null
  videoRef: React.RefObject<HTMLVideoElement | null>
  currentTime: number
  duration: number
  segments: TranscriptSegment[]
  activeId: number | null
  preview: { fontSize: number; color: string; bg: string }
  playbackRate: number
  onTimeUpdate: (t: number) => void
  onDurationChange: (d: number) => void
  onPlaybackRate: (r: number) => void
  onPickFile: () => void
}

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2]

export default function MediaStage({
  media,
  videoRef,
  currentTime,
  duration,
  segments,
  activeId,
  preview,
  playbackRate,
  onTimeUpdate,
  onDurationChange,
  onPlaybackRate,
  onPickFile
}: Props): React.JSX.Element {
  const isAudio = media ? /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(media.name) : false
  const active = segments.find((s) => s.id === activeId) ?? null
  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0
  const [playing, setPlaying] = useState(false)

  const seek = (seconds: number): void => {
    const el = videoRef.current
    if (!el) return
    el.currentTime = Math.max(0, Math.min(seconds, duration || seconds))
    onTimeUpdate(el.currentTime)
  }

  const togglePlay = (): void => {
    const el = videoRef.current
    if (!el) return
    if (el.paused) void el.play()
    else el.pause()
  }

  const scrubRef = useRef<HTMLInputElement>(null)

  // Keep the progress bar painted from the live media element. Runs on animation
  // frames while playing so it stays smooth (timeupdate only fires ~4x/second).
  const paintScrub = useCallback((): void => {
    const el = videoRef.current
    const bar = scrubRef.current
    if (!el || !bar || bar.matches(':active')) return
    const d = el.duration && Number.isFinite(el.duration) ? el.duration : duration
    if (d > 0) bar.value = String(Math.min(100, (el.currentTime / d) * 100))
  }, [videoRef, duration])

  useEffect(() => {
    paintScrub()
  }, [progressPct, paintScrub])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = (): void => {
      paintScrub()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, paintScrub])

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackRate
  }, [playbackRate, videoRef, media])

  // Karaoke: highlight the word currently being spoken.
  const renderActiveText = (): React.ReactNode => {
    if (!active) return null
    if (active.words && active.words.length) {
      return active.words.map((w, i) => {
        const on = currentTime >= w.start - 0.02 && currentTime <= w.end + 0.02
        return (
          <span key={i} className={on ? 'kw kw-on' : 'kw'}>
            {w.text}{' '}
          </span>
        )
      })
    }
    return active.text
  }

  return (
    <section className="stage">
      <div className="stage-frame">
        {media ? (
          <>
            <video
              ref={videoRef}
              className={isAudio ? 'video video-audio' : 'video'}
              src={media.url}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => onDurationChange(e.currentTarget.duration)}
              onDurationChange={(e) => onDurationChange(e.currentTarget.duration)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              controls={false}
              playsInline
            />
            {isAudio && (
              <div className="audio-placeholder">
                <div className="audio-icon">♪</div>
                <div className="audio-name">{media.name}</div>
              </div>
            )}
          </>
        ) : (
          <button className="dropzone" onClick={onPickFile}>
            <div className="dropzone-icon">⬆</div>
            <div className="dropzone-title">Choose a video or audio file</div>
            <div className="dropzone-sub">or drag files in · MP4 · MOV · MKV · MP3 · WAV · M4A</div>
          </button>
        )}

        {media && !isAudio && active && (
          <div className="subtitle-overlay" aria-live="polite">
            <span
              className="subtitle-overlay-text"
              style={{
                fontSize: `${preview.fontSize}px`,
                color: preview.color,
                background: preview.bg
              }}
            >
              {renderActiveText()}
            </span>
          </div>
        )}
      </div>

      {media && isAudio && active && (
        <div className="audio-caption">
          <span style={{ color: preview.color, background: preview.bg }}>{renderActiveText()}</span>
        </div>
      )}

      <div className="transport">
        <button className="btn-icon" onClick={togglePlay} disabled={!media} title="Play / pause (Space)">
          {playing ? '❚❚' : '▶'}
        </button>
        <button className="btn-icon" onClick={() => seek(currentTime - 3)} disabled={!media} title="Back 3s (←)">
          ↺3
        </button>
        <span className="time-readout">{formatClock(currentTime)}</span>
        <input
          ref={scrubRef}
          className="scrub"
          type="range"
          min={0}
          max={100}
          step={0.1}
          defaultValue={0}
          onChange={(e) => seek((Number(e.target.value) / 100) * duration)}
          disabled={!media}
        />
        <span className="time-readout dim">{formatClock(duration)}</span>
        <select
          className="speed-select"
          value={playbackRate}
          onChange={(e) => onPlaybackRate(Number(e.target.value))}
          disabled={!media}
          title="Playback speed ( [ and ] )"
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
      </div>
    </section>
  )
}
