import type * as React from 'react'

interface Props {
  segmentCount: number
  busy: boolean
  canBurn: boolean
  lastExport: string | null
  onExport: (kind: 'srt' | 'vtt' | 'txt') => void
  onBurnIn: () => void
}

export default function ExportBar({
  segmentCount,
  busy,
  canBurn,
  lastExport,
  onExport,
  onBurnIn
}: Props): React.JSX.Element {
  const disabled = busy || segmentCount === 0
  return (
    <div className="exportbar">
      <div className="export-group">
        <span className="export-label">Export</span>
        <button className="chip" onClick={() => onExport('srt')} disabled={disabled} title="SubRip subtitles (.srt)">
          SRT
        </button>
        <button className="chip" onClick={() => onExport('vtt')} disabled={disabled} title="WebVTT subtitles (.vtt)">
          VTT
        </button>
        <button className="chip" onClick={() => onExport('txt')} disabled={disabled} title="Plain text transcript (.txt)">
          TXT
        </button>
      </div>
      <button
        className="btn-burn"
        onClick={onBurnIn}
        disabled={disabled || !canBurn}
        title={canBurn ? 'Render a new video with subtitles burned in' : 'Burn-in needs a video file'}
      >
        🔥 Burn into video
      </button>
      {lastExport && (
        <span className="last-export" title={lastExport}>
          saved · {lastExport.split(/[\\/]/).pop()}
        </span>
      )}
    </div>
  )
}