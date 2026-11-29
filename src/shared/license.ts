/** Licence types + constants shared between the main process and the renderer. */

export type LicenseStatus = 'trial' | 'licensed' | 'trial-exhausted' | 'expired' | 'invalid'

export type LicenseProvider = 'offline' | 'polar' | 'none'

export interface LicensePayload {
  v: number
  id: string
  n?: string
  e?: string
  iat: number
  maj?: number
  exp?: number | null
}

export interface LicenseState {
  status: LicenseStatus
  licensed: boolean
  canTranscribe: boolean
  key: string | null
  name: string | null
  email: string | null
  provider: LicenseProvider
  issuedAt: number | null
  expiresAt: number | null
  major: number | null
  trialMinutesUsed: number
  trialMinutesLimit: number
  trialMinutesLeft: number
  /** Set when a licence exists but could not be re-checked (offline / provider down). */
  stale?: boolean
  message?: string
}

export interface ActivateResult {
  ok: boolean
  state: LicenseState
  error?: string
}

export interface LicenseConfig {
  provider: LicenseProvider
  /** True when the provider has been fully configured (org + benefit ids present). */
  providerConfigured: boolean
  checkoutUrl: string
  priceLabel: string
  offlineKeysSupported: boolean
}

export const TRIAL_MINUTES = 120
export const KEY_PREFIX = 'SUBL1'
