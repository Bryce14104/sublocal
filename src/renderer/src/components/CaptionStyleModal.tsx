import { useState } from 'react'
import type * as React from 'react'
import { CAPTION_STYLES, FONT_CHOICES, captionBoxCss, type CaptionStyle } from '../captionStyles'
import Modal from './Modal'

interface Props {
  style: CaptionStyle
  styleKey: string
  onChange: (patch: Partial<CaptionStyle>) => void
  onPreset: (key: string) => void
  onClose: () => void
}

const SAMPLE = 'This is how your captions look on screen.'

const PRESET_LABELS: Record<string, string> = {
  default: 'Default',
  bold: 'Bold',
  clean: 'Clean',
  large: 'Large',
  social: 'Social (safe area)'
}

const ASPECTS: Array<{ id: string; w: number; h: number; label: string }> = [
  { id: '9:16', w: 9, h: 16, label: 'Vertical 9:16' },
  { id: '16:9', w: 16, h: 9, label: 'Landscape 16:9' },
  { id: '1:1', w: 1, h: 1, label: 'Square 1:1' }
]

/** The nine ASS alignment anchors, laid out the way they sit on screen. */
const ALIGNMENTS = [7, 8, 9, 4, 5, 6, 1, 2, 3]

function alignCss(a: number): React.CSSProperties {
  const col = a % 3 // 1 = left, 2 = centre, 0 = right
  const row = a >= 7 ? 'top' : a >= 4 ? 'middle' : 'bottom'
  return {
    justifyContent: col === 1 ? 'flex-start' : col === 0 ? 'flex-end' : 'center',
    alignItems: row === 'top' ? 'flex-start' : row === 'bottom' ? 'flex-end' : 'center'
  }
}

export default function CaptionStyleModal({
  style,
  styleKey,
  onChange,
  onPreset,
  onClose
}: Props): React.JSX.Element {
  const [aspect, setAspect] = useState(ASPECTS[0])

  // Preview geometry: the clip rectangle equals the frame, so the caption sits exactly
  // where it will in the real preview and the burn-in.
  const long = 300
  const pw = aspect.w >= aspect.h ? long : Math.round((long * aspect.w) / aspect.h)
  const ph = aspect.h >= aspect.w ? long : Math.round((long * aspect.h) / aspect.w)
  const overlay = captionBoxCss(style, { x: 0, y: 0, w: pw, h: ph }, { w: pw, h: ph })

  return (
    <Modal
      title="Caption style"
      subtitle="Applies to the preview and to Burn into video."
      onClose={onClose}
      width={800}
      footer={
        <>
          <div className="cap-aspects">
            {ASPECTS.map((a) => (
              <button
                key={a.id}
                className={`chip${aspect.id === a.id ? ' chip-on' : ''}`}
                onClick={() => setAspect(a)}
                title={a.label}
              >
                {a.id}
              </button>
            ))}
          </div>
          <div className="modal-foot-actions">
            {Object.keys(CAPTION_STYLES).map((k) => (
              <button
                key={k}
                className={`chip${styleKey === k ? ' chip-on' : ''}`}
                onClick={() => onPreset(k)}
              >
                {PRESET_LABELS[k] ?? k}
              </button>
            ))}
            <button className="btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      }
    >
      <div className="cap-layout">
        <div className="cap-preview-col">
          <div className="cap-preview" style={{ width: pw, height: ph }}>
            <div className="cap-preview-bg" />
            <div style={overlay.container}>
              <span style={overlay.text}>{SAMPLE}</span>
            </div>
          </div>
          <span className="dim" style={{ fontSize: 11 }}>
            Live preview
          </span>
        </div>

        <div className="cap-controls">
          <div className="cap-row">
            <span>Font</span>
            <select value={style.fontName} onChange={(e) => onChange({ fontName: e.target.value })}>
              {FONT_CHOICES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="cap-row">
            <span>Size</span>
            <div className="cap-inline">
              <input
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={Math.round(style.sizeFraction * 1000) / 10}
                onChange={(e) => onChange({ sizeFraction: Number(e.target.value) / 100 })}
              />
              <em className="cap-value">{Math.round(style.sizeFraction * 1080)}px</em>
              <button
                className={`chip${style.bold ? ' chip-on' : ''}`}
                onClick={() => onChange({ bold: !style.bold })}
                title="Bold"
              >
                B
              </button>
            </div>
          </div>

          <div className="cap-row">
            <span>Text</span>
            <div className="cap-inline">
              <input
                type="color"
                value={style.textColor}
                onChange={(e) => onChange({ textColor: e.target.value })}
                title="Text colour"
              />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(style.textOpacity * 100)}
                onChange={(e) => onChange({ textOpacity: Number(e.target.value) / 100 })}
                title="Text opacity"
              />
              <em className="cap-value">{Math.round(style.textOpacity * 100)}%</em>
            </div>
          </div>

          <div className="cap-row">
            <span>Background</span>
            <div className="cap-inline">
              <button
                className={`chip${style.boxed ? ' chip-on' : ''}`}
                onClick={() => onChange({ boxed: !style.boxed })}
                title="Draw a box behind the text"
              >
                {style.boxed ? 'Box on' : 'Box off'}
              </button>
              <input
                type="color"
                value={style.boxColor}
                onChange={(e) => onChange({ boxColor: e.target.value })}
                disabled={!style.boxed}
                title="Background colour"
              />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(style.boxOpacity * 100)}
                onChange={(e) => onChange({ boxOpacity: Number(e.target.value) / 100 })}
                disabled={!style.boxed}
                title="Background opacity"
              />
              <em className="cap-value">{style.boxed ? `${Math.round(style.boxOpacity * 100)}%` : 'off'}</em>
            </div>
          </div>

          <div className="cap-row">
            <span>Outline</span>
            <div className="cap-inline">
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={style.outlinePx}
                onChange={(e) => onChange({ outlinePx: Number(e.target.value) })}
                disabled={style.boxed}
                title={style.boxed ? 'Turn the box off to use an outline' : 'Outline width'}
              />
              <em className="cap-value">{style.boxed ? '—' : style.outlinePx}</em>
            </div>
          </div>

          <div className="cap-row">
            <span>Position</span>
            <div className="cap-grid">
              {ALIGNMENTS.map((a) => (
                <button
                  key={a}
                  className={style.alignment === a ? 'on' : ''}
                  style={alignCss(a)}
                  onClick={() => onChange({ alignment: a })}
                  title="Where the captions sit"
                >
                  <i />
                </button>
              ))}
            </div>
          </div>

          <div className="cap-row">
            <span>Margin</span>
            <div className="cap-inline">
              <input
                type="range"
                min={0}
                max={40}
                value={Math.round(style.marginFraction * 100)}
                onChange={(e) => onChange({ marginFraction: Number(e.target.value) / 100 })}
                title="Distance from the edge"
              />
              <em className="cap-value">{Math.round(style.marginFraction * 100)}%</em>
            </div>
          </div>

          <p className="cap-hint dim">
            Tip: the <strong>Social (safe area)</strong> preset lifts captions clear of the TikTok /
            Reels / Shorts interface, so the app's description never covers your subtitles.
          </p>
        </div>
      </div>
    </Modal>
  )
}
