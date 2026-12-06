/**
 * Caption style presets, plus the geometry helper shared by the in-app preview and the
 * style editor.
 *
 * Sizes are fractions of the video height, so the on-screen preview, the editor and the
 * burned-in export all agree at any resolution.
 */
import type * as React from 'react'

export interface CaptionStyle {
  fontName: string
  sizeFraction: number // font size as a fraction of the video height
  textColor: string // '#RRGGBB'
  textOpacity: number // 0..1
  bold: boolean
  outlinePx: number // outline width for the non-boxed styles (measured against 1080p)
  boxed: boolean
  boxColor: string // '#RRGGBB'
  boxOpacity: number // 0..1
  marginFraction: number // distance from the frame edge, as a fraction of the video height
  /** ASS alignment: 7/8/9 top, 4/5/6 middle, 1/2/3 bottom. */
  alignment: number
}

export const CAPTION_STYLES: Record<string, CaptionStyle> = {
  default: {
    fontName: 'Arial',
    sizeFraction: 0.045,
    textColor: '#ffffff',
    textOpacity: 1,
    bold: false,
    outlinePx: 3,
    boxed: true,
    boxColor: '#000000',
    boxOpacity: 0.72,
    marginFraction: 0.04,
    alignment: 2
  },
  bold: {
    fontName: 'Arial',
    sizeFraction: 0.055,
    textColor: '#ffe14d',
    textOpacity: 1,
    bold: true,
    outlinePx: 3,
    boxed: true,
    boxColor: '#000000',
    boxOpacity: 0.82,
    marginFraction: 0.04,
    alignment: 2
  },
  clean: {
    fontName: 'Arial',
    sizeFraction: 0.05,
    textColor: '#ffffff',
    textOpacity: 1,
    bold: false,
    outlinePx: 3,
    boxed: false,
    boxColor: '#000000',
    boxOpacity: 0,
    marginFraction: 0.04,
    alignment: 2
  },
  large: {
    fontName: 'Arial',
    sizeFraction: 0.062,
    textColor: '#ffffff',
    textOpacity: 1,
    bold: false,
    outlinePx: 3,
    boxed: true,
    boxColor: '#000000',
    boxOpacity: 0.72,
    marginFraction: 0.04,
    alignment: 2
  },
  // Keeps captions clear of the TikTok / Reels / Shorts UI along the bottom of the frame.
  social: {
    fontName: 'Arial',
    sizeFraction: 0.052,
    textColor: '#ffffff',
    textOpacity: 1,
    bold: true,
    outlinePx: 4,
    boxed: true,
    boxColor: '#000000',
    boxOpacity: 0.6,
    marginFraction: 0.22,
    alignment: 2
  }
}

export const DEFAULT_CAPTION_STYLE = CAPTION_STYLES.default

/** Fonts a person is likely to actually have installed on macOS / Windows. */
export const FONT_CHOICES = [
  'Arial',
  'Helvetica',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Impact',
  'Comic Sans MS'
]

/** '#RRGGBB' (or '#RGB') + opacity (0..1) -> 'rgba(r,g,b,a)'. */
export function rgba(hex: string, opacity: number): string {
  const raw = hex.replace('#', '').trim()
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw.padEnd(6, '0').slice(0, 6)
  const r = parseInt(full.slice(0, 2), 16) || 0
  const g = parseInt(full.slice(2, 4), 16) || 0
  const b = parseInt(full.slice(4, 6), 16) || 0
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacity))})`
}

/** Outline (drop-shadow) for the un-boxed styles, in the same units the burn-in uses. */
export function outlineShadow(style: CaptionStyle, fontSize: number): string | undefined {
  if (style.boxed) return undefined
  const w = Math.max(1, Math.round((fontSize * style.outlinePx) / 40))
  return `${w}px 0 0 #000, -${w}px 0 0 #000, 0 ${w}px 0 #000, 0 -${w}px 0 #000, ${w}px ${w}px 0 #000, -${w}px -${w}px 0 #000`
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * CSS for the caption overlay. `media` is the video rectangle inside the frame and
 * `frame` is the frame size — the same geometry the burn-in uses, so the preview and the
 * exported video match.
 */
export function captionBoxCss(
  style: CaptionStyle,
  media: Rect,
  frame: { w: number; h: number }
): { container: React.CSSProperties; text: React.CSSProperties } {
  const fontSize = Math.max(10, Math.round(media.h * style.sizeFraction))
  const padY = style.boxed ? Math.round(fontSize * 0.24) : 0
  const padX = style.boxed ? Math.round(fontSize * 0.5) : 0
  const marginPx = Math.round(media.h * style.marginFraction)

  const v = style.alignment >= 7 ? 'top' : style.alignment >= 4 ? 'middle' : 'bottom'
  const h = style.alignment % 3 === 1 ? 'left' : style.alignment % 3 === 0 ? 'right' : 'center'

  const container: React.CSSProperties = {
    position: 'absolute',
    left: media.x,
    width: media.w || undefined,
    display: 'flex',
    justifyContent: h === 'left' ? 'flex-start' : h === 'right' ? 'flex-end' : 'center'
  }
  if (v === 'top') container.top = media.y + marginPx
  else if (v === 'middle') {
    container.top = media.y + media.h / 2
    container.transform = 'translateY(-50%)'
  } else container.bottom = frame.h - media.y - media.h + marginPx

  const text: React.CSSProperties = {
    display: 'inline-block',
    maxWidth: '92%',
    lineHeight: 1.28,
    textAlign: h,
    whiteSpace: 'pre-wrap',
    fontSize: `${fontSize}px`,
    color: rgba(style.textColor, style.textOpacity),
    fontWeight: style.bold ? 700 : 600,
    background: style.boxed ? rgba(style.boxColor, style.boxOpacity) : 'transparent',
    padding: style.boxed ? `${padY}px ${padX}px` : undefined,
    borderRadius: style.boxed ? `${Math.round(fontSize * 0.14)}px` : undefined,
    textShadow: outlineShadow(style, fontSize)
  }

  return { container, text }
}
