/**
 * Caption style presets.
 *
 * Sizes are expressed as fractions of the video height so the in-app preview and the
 * burned-in export always agree, at any resolution.
 */
export interface CaptionStyle {
  sizeFraction: number
  textColor: string
  boxed: boolean
  boxColor: string
  outlinePx: number // measured against a 1080p frame
  bold: boolean
  marginFraction: number
}

export const CAPTION_STYLES: Record<string, CaptionStyle> = {
  default: {
    sizeFraction: 0.045,
    textColor: '#ffffff',
    boxed: true,
    boxColor: 'rgba(0,0,0,0.72)',
    outlinePx: 3,
    bold: false,
    marginFraction: 0.04
  },
  bold: {
    sizeFraction: 0.055,
    textColor: '#ffe14d',
    boxed: true,
    boxColor: 'rgba(0,0,0,0.82)',
    outlinePx: 3,
    bold: true,
    marginFraction: 0.04
  },
  clean: {
    sizeFraction: 0.05,
    textColor: '#ffffff',
    boxed: false,
    boxColor: 'rgba(0,0,0,0)',
    outlinePx: 3,
    bold: false,
    marginFraction: 0.04
  },
  large: {
    sizeFraction: 0.062,
    textColor: '#ffffff',
    boxed: true,
    boxColor: 'rgba(0,0,0,0.72)',
    outlinePx: 3,
    bold: false,
    marginFraction: 0.04
  }
}

export const DEFAULT_CAPTION_STYLE = CAPTION_STYLES.default
