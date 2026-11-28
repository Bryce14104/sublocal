import type * as React from 'react'

interface Props {
  segmentCount: number
  busy: boolean
  canBurn: boolean
  lastExport: string | null
  onOpenExport: () => void
  onBurnIn: () => void
}

export default function ExportBar({
  segmentCount,
  busy,
  canBurn,
  lastExport,
  onOpenExport,
  onBurnIn
}: Props): React.JSX.Element {
  const disabled = busy || segmentCount === 0
  return (
    <div className="exportbar">
      <button className="btn-export" onClick={onOpenExport} disabled={disabled} title="Choose format and options">
        ⬇ Export
      </button>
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
