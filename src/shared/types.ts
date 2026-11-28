/** Types shared between the main process, preload bridge, and renderer UI. */

export interface TranscriptSegment {
  id: number
  start: number // seconds
  end: number // seconds
  text: string
}

export interface TranscribeOptions {
  model: string
  language: string // 'auto' or an ISO code like 'en', 'es'
}

export type TranscribeStage = 'extract' | 'download' | 'model' | 'transcribe' | 'done'

export interface TranscribeProgress {
  stage: TranscribeStage
  progress?: number
  message?: string
}

export interface TranscriptResult {
  text: string
  segments: TranscriptSegment[]
  duration: number
  language: string
  model: string
}

export interface OpenedMedia {
  path: string
  url: string
  name: string
}

export interface SaveRequest {
  defaultName: string
  content: string
  extension: string // e.g. 'srt'
}

export interface BurnInRequest {
  videoPath: string
  srt: string
  defaultName: string
  style?: {
    fontSize?: number
    fontName?: string
    primaryColor?: string
    outline?: number
    marginV?: number
    bold?: boolean
    boxed?: boolean
    backColor?: string
  }
}

export interface BurnInProgress {
  progress: number
  message: string
}

export interface Api {
  openMedia(): Promise<OpenedMedia | null>
  getPathForFile(file: File): string
  transcribe(options: TranscribeOptions & { path: string }): Promise<TranscriptResult>
  onTranscribeProgress(cb: (p: TranscribeProgress) => void): () => void
  saveSubtitles(req: SaveRequest): Promise<string | null>
  burnIn(req: BurnInRequest): Promise<string | null>
  onBurnProgress(cb: (p: BurnInProgress) => void): () => void
  revealInFolder(path: string): Promise<void>
  models(): Promise<Array<{ key: string; label: string; sizeMB: number; multilingual: boolean }>>
}
