/** Types shared between the main process, preload bridge, and renderer UI. */
import type { LicenseState, LicenseConfig, ActivateResult } from './license'

export type { LicenseState, LicenseConfig, ActivateResult, LicenseStatus, LicenseProvider } from './license'

export interface TranscriptWord {
  text: string
  start: number
  end: number
}

export interface TranscriptSegment {
  id: number
  start: number // seconds
  end: number // seconds
  text: string
  speaker?: string
  words?: TranscriptWord[]
}

export interface TranscriptResult {
  text: string
  segments: TranscriptSegment[]
  duration: number
  language: string
  model: string
  wordLevel: boolean
  corrections?: number
}

export interface TranscribeOptions {
  model: string
  language: string // 'auto' or an ISO code like 'en', 'es'
  translate: boolean // translate to English
  vocabulary: string // custom vocabulary / initial prompt
}

export type TranscribeStage = 'extract' | 'download' | 'model' | 'transcribe' | 'done'

export interface TranscribeProgress {
  stage: TranscribeStage
  progress?: number
  message?: string
}

export interface ModelInfo {
  key: string
  id: string
  label: string
  tier: string
  sizeMB: number
  multilingual: boolean
  timestamped: boolean
  cached: boolean
  note?: string
}

export interface ModelDownloadProgress {
  key: string
  progress: number
  message: string
  done?: boolean
  error?: string
}

export interface OpenedMedia {
  path: string
  url: string
  name: string
}

/** A wrapped caption block produced by the export reflow. */
export interface Caption {
  start: number
  end: number
  lines: string[]
  speaker?: string
}

export type ExportFormat = 'srt' | 'vtt' | 'txt' | 'md' | 'csv' | 'fcpxml'

export interface ExportOptions {
  includeTimestamps: boolean
  includeSpeakers: boolean
  maxCharsPerLine: number
  maxLinesPerCaption: number
}

export interface SaveRequest {
  defaultName: string
  content: string
  extension: string
  filters?: Array<{ name: string; extensions: string[] }>
}

export interface BurnInStyle {
  fontName: string
  sizeFraction: number // font size as a fraction of video height
  textColor: string // 'rgba(r,g,b,a)' or '#RRGGBB'
  boxed: boolean
  boxColor: string // 'rgba(r,g,b,a)' or '#RRGGBB'
  outlinePx: number
  bold: boolean
  marginFraction: number
  /** ASS alignment: 7/8/9 top, 4/5/6 middle, 1/2/3 bottom. */
  alignment?: number
}

export interface BurnInRequest {
  videoPath: string
  captions: Caption[]
  includeSpeakers: boolean
  defaultName: string
  style: BurnInStyle
}

export interface BurnInProgress {
  progress: number
  message: string
}

export type BatchStatus = 'pending' | 'transcribing' | 'exporting' | 'done' | 'error'

export interface BatchItemProgress {
  path: string
  name: string
  index: number
  total: number
  status: BatchStatus
  progress: number
  message?: string
  error?: string
  outputPath?: string
}

export interface BatchRequest {
  files: string[]
  model: string
  language: string
  translate: boolean
  vocabulary: string
  outputDir: string
  format: Exclude<ExportFormat, 'csv' | 'fcpxml'>
  options: ExportOptions
}

export interface Api {
  openMedia(): Promise<OpenedMedia | null>
  openMediaMulti(): Promise<OpenedMedia[]>
  scanMedia(dir: string): Promise<OpenedMedia[]>
  getPathForFile(file: File): string
  models(): Promise<ModelInfo[]>
  downloadModel(key: string): Promise<ModelInfo[]>
  deleteModel(key: string): Promise<ModelInfo[]>
  onModelProgress(cb: (p: ModelDownloadProgress) => void): () => void
  transcribe(options: TranscribeOptions & { path: string }): Promise<TranscriptResult>
  onTranscribeProgress(cb: (p: TranscribeProgress) => void): () => void
  saveFile(req: SaveRequest): Promise<string | null>
  pickDirectory(title: string): Promise<string | null>
  burnIn(req: BurnInRequest): Promise<string | null>
  onBurnProgress(cb: (p: BurnInProgress) => void): () => void
  runBatch(req: BatchRequest): Promise<void>
  cancelBatch(): Promise<void>
  onBatchProgress(cb: (p: BatchItemProgress) => void): () => void
  revealInFolder(path: string): Promise<void>
  licenseState(): Promise<LicenseState>
  licenseConfig(): Promise<LicenseConfig>
  activateLicense(key: string): Promise<ActivateResult>
  deactivateLicense(): Promise<LicenseState>
  refreshLicense(): Promise<LicenseState>
  openCheckout(plan?: 'monthly' | 'lifetime'): Promise<string>
}
