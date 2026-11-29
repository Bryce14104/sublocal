import { app, safeStorage } from 'electron'
import { createPublicKey, verify as cryptoVerify, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  KEY_PREFIX,
  TRIAL_MINUTES,
  type LicenseConfig,
  type LicensePayload,
  type LicenseProvider,
  type LicenseState,
  type LicenseStatus,
  type ActivateResult
} from '@shared/license'

/**
 * Licence manager.
 *
 * Two backends behind one interface:
 *   - 'offline'      Ed25519-signed keys verified with the public key embedded below.
 *                    No server, works forever offline. Sign keys with scripts/make-license.mjs.
 *   - 'lemonsqueezy' activate/validate/deactivate against the Lemon Squeezy licence API.
 *                    Gives device activation limits, revocation and subscription expiry.
 *
 * Design rules:
 *   - Never brick a paying customer. A validation failure caused by being offline must
 *     keep the app working (we only downgrade on an explicit "not valid" answer).
 *   - The licence key is stored encrypted via safeStorage (OS keychain) where available.
 */

// Public key for offline licence verification. The matching private key lives at
// ~/.sublocal-license/private.pem and must never be committed or shipped.
const PUBLIC_KEY_B64 = 'MCowBQYDK2VwAyEAgeLAgnviCLRXLaIey4Np5lnU29OjOFvI5VSrx38iJyM='

// ---- provider configuration (edit these once your store exists) ----
const CONFIGURED_PROVIDER: LicenseProvider =
  process.env.SUBLOCAL_LICENSE_PROVIDER === 'lemonsqueezy' ? 'lemonsqueezy' : 'offline'
const LEMON_API = process.env.SUBLOCAL_LEMONSQUEEZY_API || 'https://api.lemonsqueezy.com'
const CHECKOUT_URL =
  process.env.SUBLOCAL_CHECKOUT_URL || 'https://sublocal.lemonsqueezy.com/checkout/buy/REPLACE-WITH-YOUR-PRODUCT-ID'

/** How long an unvalidated Lemon Squeezy licence keeps working offline. */
const OFFLINE_GRACE_DAYS = 30

interface StoredLicense {
  key: string // encrypted (base64) when safeStorage is available
  encrypted: boolean
  provider: LicenseProvider
  instanceId?: string
  activatedAt: number
  lastValidatedAt: number
  name?: string
  email?: string
  expiresAt?: number | null
  major?: number | null
}

interface Store {
  installId: string
  trialMinutesUsed: number
  license?: StoredLicense
}

let cache: Store | null = null

function storePath(): string {
  return process.env.SUBLOCAL_LICENSE_FILE || join(app.getPath('userData'), 'license.json')
}

async function load(): Promise<Store> {
  if (cache) return cache
  try {
    const raw = await readFile(storePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<Store>
    cache = {
      installId: parsed.installId || randomUUID(),
      trialMinutesUsed: typeof parsed.trialMinutesUsed === 'number' ? parsed.trialMinutesUsed : 0,
      license: parsed.license
    }
  } catch {
    cache = { installId: randomUUID(), trialMinutesUsed: 0 }
    await save()
  }
  return cache
}

async function save(): Promise<void> {
  if (!cache) return
  const path = storePath()
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(cache, null, 2), 'utf8')
}

function encryptKey(key: string): { key: string; encrypted: boolean } {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return { key: safeStorage.encryptString(key).toString('base64'), encrypted: true }
    }
  } catch {
    /* fall through to plaintext */
  }
  return { key, encrypted: false }
}

function decryptKey(stored: StoredLicense): string | null {
  try {
    if (stored.encrypted) return safeStorage.decryptString(Buffer.from(stored.key, 'base64'))
    return stored.key
  } catch {
    return null
  }
}

function appMajor(): number {
  const override = process.env.SUBLOCAL_APP_MAJOR
  if (override) return Number(override) || 0
  try {
    return Number(app.getVersion().split('.')[0]) || 0
  } catch {
    return 0
  }
}

/** Verify an offline signed key. Returns the payload on success. */
export function verifyOfflineKey(key: string): { ok: boolean; payload?: LicensePayload; error?: string } {
  const parts = key.trim().split('.')
  if (parts.length !== 3 || parts[0] !== KEY_PREFIX) {
    return { ok: false, error: "That doesn't look like a SubLocal licence key." }
  }
  const [, payloadB64, sigB64] = parts

  let signatureOk = false
  try {
    const publicKey = createPublicKey({
      key: Buffer.from(PUBLIC_KEY_B64, 'base64'),
      format: 'der',
      type: 'spki'
    })
    signatureOk = cryptoVerify(null, Buffer.from(payloadB64, 'utf8'), publicKey, Buffer.from(sigB64, 'base64url'))
  } catch {
    signatureOk = false
  }
  if (!signatureOk) return { ok: false, error: 'This licence key is not valid.' }

  let payload: LicensePayload
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as LicensePayload
  } catch {
    return { ok: false, error: 'This licence key is damaged.' }
  }
  if (payload.v !== 1) return { ok: false, error: 'Unsupported licence version.' }
  if (payload.exp && payload.exp * 1000 < Date.now()) return { ok: false, error: 'This licence has expired.' }
  if (payload.maj != null && appMajor() > payload.maj) {
    return { ok: false, error: `This licence covers version ${payload.maj}.x — an upgrade is needed for this release.` }
  }
  return { ok: true, payload }
}

// ---------------- Lemon Squeezy ----------------

interface LemonActivateResponse {
  activated?: boolean
  error?: string
  license_key?: { status?: string; expires_at?: string | null; key?: string }
  instance?: { id?: string; name?: string }
  meta?: { customer_name?: string; customer_email?: string }
}

async function lemonPost(path: string, body: Record<string, unknown>): Promise<any> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(`${LEMON_API}${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body as Record<string, string>).toString(),
      signal: controller.signal
    })
    return (await res.json()) as LemonActivateResponse
  } finally {
    clearTimeout(timer)
  }
}

function lemonExpiry(data: LemonActivateResponse): number | null {
  const raw = data.license_key?.expires_at
  if (!raw) return null
  const t = Date.parse(raw)
  return Number.isNaN(t) ? null : t
}

// ---------------- state ----------------

function computeState(store: Store, opts: { stale?: boolean; message?: string } = {}): LicenseState {
  const trialLeft = Math.max(0, TRIAL_MINUTES - store.trialMinutesUsed)
  const lic = store.license
  const base = {
    key: null as string | null,
    name: lic?.name ?? null,
    email: lic?.email ?? null,
    provider: (lic?.provider ?? 'none') as LicenseProvider,
    issuedAt: lic?.activatedAt ?? null,
    expiresAt: lic?.expiresAt ?? null,
    major: lic?.major ?? null,
    trialMinutesUsed: Math.round(store.trialMinutesUsed),
    trialMinutesLimit: TRIAL_MINUTES,
    trialMinutesLeft: Math.round(trialLeft),
    stale: opts.stale,
    message: opts.message
  }

  if (lic) {
    const key = decryptKey(lic)
    const expired = lic.expiresAt != null && lic.expiresAt < Date.now()
    const status: LicenseStatus = expired ? 'expired' : 'licensed'
    return {
      ...base,
      key: key ? maskKey(key) : null,
      status,
      licensed: !expired,
      canTranscribe: !expired
    }
  }

  const status: LicenseStatus = trialLeft > 0 ? 'trial' : 'trial-exhausted'
  return { ...base, status, licensed: false, canTranscribe: trialLeft > 0 }
}

function maskKey(key: string): string {
  const parts = key.split('.')
  if (parts.length === 3) return `${parts[0]}.••••••••.${parts[2].slice(0, 4)}…`
  return '••••••••'
}

export async function getState(): Promise<LicenseState> {
  return computeState(await load())
}

export async function canTranscribe(): Promise<{ allowed: boolean; state: LicenseState }> {
  const state = await getState()
  return { allowed: state.canTranscribe, state }
}

export function getConfig(): LicenseConfig {
  return {
    provider: CONFIGURED_PROVIDER,
    checkoutUrl: CHECKOUT_URL,
    offlineKeysSupported: true
  }
}

/** Add transcribed minutes to the trial counter (no-op once licensed). */
export async function recordUsage(minutes: number): Promise<LicenseState> {
  const store = await load()
  if (!store.license && minutes > 0) {
    store.trialMinutesUsed += minutes
    await save()
  }
  return computeState(store)
}

export async function activate(rawKey: string): Promise<ActivateResult> {
  const key = rawKey.trim()
  if (!key) return { ok: false, state: await getState(), error: 'Enter a licence key.' }

  const store = await load()

  // Offline signed keys always verify locally, regardless of provider.
  const offline = verifyOfflineKey(key)
  if (offline.ok && offline.payload) {
    const p = offline.payload
    store.license = {
      ...encryptKey(key),
      provider: 'offline',
      activatedAt: Date.now(),
      lastValidatedAt: Date.now(),
      name: p.n,
      email: p.e,
      expiresAt: p.exp ? p.exp * 1000 : null,
      major: p.maj ?? null
    }
    await save()
    return { ok: true, state: computeState(store) }
  }

  // Provider-backed key (e.g. Lemon Squeezy).
  if (CONFIGURED_PROVIDER === 'lemonsqueezy') {
    try {
      const data = await lemonPost('/v1/licenses/activate', {
        license_key: key,
        instance_name: `SubLocal (${store.installId.slice(0, 8)})`
      })
      if (data.activated || data.license_key?.status === 'active') {
        store.license = {
          ...encryptKey(key),
          provider: 'lemonsqueezy',
          instanceId: data.instance?.id,
          activatedAt: Date.now(),
          lastValidatedAt: Date.now(),
          name: data.meta?.customer_name,
          email: data.meta?.customer_email,
          expiresAt: lemonExpiry(data),
          major: null
        }
        await save()
        return { ok: true, state: computeState(store) }
      }
      return {
        ok: false,
        state: computeState(store),
        error: data.error || 'Activation was refused. Check the key or your activation limit.'
      }
    } catch {
      return {
        ok: false,
        state: computeState(store),
        error: 'Could not reach the licence server. Check your connection and try again.'
      }
    }
  }

  return { ok: false, state: computeState(store), error: offline.error ?? 'This licence key is not valid.' }
}

export async function deactivate(): Promise<LicenseState> {
  const store = await load()
  const lic = store.license
  if (lic?.provider === 'lemonsqueezy' && lic.instanceId) {
    const key = decryptKey(lic)
    if (key) {
      try {
        await lemonPost('/v1/licenses/deactivate', { license_key: key, instance_id: lic.instanceId })
      } catch {
        /* deactivate locally regardless */
      }
    }
  }
  store.license = undefined
  await save()
  return computeState(store)
}

/**
 * Re-check a provider licence. Network failures keep the current status (grace period);
 * only an explicit invalid/expired answer downgrades.
 */
export async function refresh(): Promise<LicenseState> {
  const store = await load()
  const lic = store.license
  if (!lic || lic.provider !== 'lemonsqueezy') return computeState(store)

  const key = decryptKey(lic)
  if (!key) {
    store.license = undefined
    await save()
    return computeState(store)
  }

  const ageDays = (Date.now() - lic.lastValidatedAt) / 86400000
  if (ageDays < OFFLINE_GRACE_DAYS / 2) return computeState(store)

  try {
    const data = await lemonPost('/v1/licenses/validate', {
      license_key: key,
      instance_id: lic.instanceId
    })
    if (data.license_key?.status === 'active') {
      lic.lastValidatedAt = Date.now()
      lic.expiresAt = lemonExpiry(data)
      await save()
      return computeState(store)
    }
    if (data.error || data.license_key?.status === 'expired' || data.license_key?.status === 'disabled') {
      return computeState(store, { message: data.error || 'This licence is no longer active.' })
    }
    return computeState(store)
  } catch {
    // Offline — keep working, but flag it.
    return computeState(store, { stale: true, message: 'Offline — licence will be re-checked when you reconnect.' })
  }
}
