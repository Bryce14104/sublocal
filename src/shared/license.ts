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
  /** Optional second option: a subscription checkout and its price. */
  checkoutUrlMonthly: string
  priceLabelMonthly: string
  offlineKeysSupported: boolean
}

/**
 * Free trial length in minutes of audio. 30 is deliberate: enough to transcribe one
 * podcast episode or a few YouTube videos (so the value is proven), but short enough
 * that anyone with a real backlog hits the wall while still wanting it.
 */
export const TRIAL_MINUTES = 30
export const KEY_PREFIX = 'SUBL1'
