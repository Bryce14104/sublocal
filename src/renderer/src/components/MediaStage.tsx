import { useEffect, useRef, useState } from 'react'
import type * as React from 'react'
import type { OpenedMedia, TranscriptSegment } from '@shared/types'
import { formatClock } from '../lib/time'

interface Props {
  media: OpenedMedia | null
  videoRef: React.RefObject<HTMLVideoElement | null>
  currentTime: number
  duration: number
  segments: TranscriptSegment[]
  activeId: number | null
  preview: { fontSize: number; color: string; bg: string }
  onTimeUpdate: (t: number) => void
  onDurationChange: (d: number) => void
  onPickFile: () => void
}

export default function MediaStage({
  media,
  videoRef,
  currentTime,
  duration,
  segments,
  activeId,
  preview,
  onTimeUpdate,
  onDurationChange,
  onPickFile
}: Props): React.JSX.Element {
  const isAudio = media ? /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(media.name) : false
  const active = segments.find((s) => s.id === activeId) ?? null
  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0
  const [playing, setPlaying] = useState(false)

  const togglePlay = (): void => {
    const el = videoRef.current
    if (!el) return
    if (el.paused) void el.play()
    else el.pause()
  }

  const seek = (seconds: number): void => {
    const el = videoRef.current
    if (!el) return
    el.currentTime = Math.max(0, Math.min(seconds, duration || seconds))
    onTimeUpdate(el.currentTime)
  }

  const scrubRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (scrubRef.current && !scrubRef.current.matches(':active')) {
      scrubRef.current.value = String(progressPct)
    }
  }, [progressPct])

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
            <div className="dropzone-sub">MP4 · MOV · MKV · MP3 · WAV · M4A and more</div>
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
              {active.text}
            </span>
          </div>
        )}
      </div>

      {media && isAudio && active && (
        <div className="audio-caption">
          <span style={{ color: preview.color, background: preview.bg }}>{active.text}</span>
        </div>
      )}

      <div className="transport">
        <button className="btn-icon" onClick={togglePlay} disabled={!media} title="Play / pause (Space)">
          {playing ? '❚❚' : '▶'}
        </button>
        <span className="time-readout">{formatClock(currentTime)}</span>
        <input
          ref={scrubRef}
          className="scrub"
          type="range"
          min={0}
          max={1000}
          step={1}
          defaultValue={0}
          onChange={(e) => seek((Number(e.target.value) / 1000) * duration)}
          disabled={!media}
        />
        <span className="time-readout dim">{formatClock(duration)}</span>
      </div>
    </section>
  )
}
