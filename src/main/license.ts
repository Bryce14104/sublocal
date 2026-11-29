import { app, safeStorage } from 'electron'
import { createPublicKey, verify as cryptoVerify, randomUUID } from 'node:crypto'
import { hostname } from 'node:os'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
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
 *
 *   'offline'  Ed25519-signed keys verified locally with the public key embedded below.
 *              No server, works forever offline. Issue keys with scripts/make-license.mjs.
 *              Works with ANY payment provider (Stripe, manual invoices, ...).
 *
 *   'polar'    Activate/validate/deactivate against Polar's public customer-portal licence
 *              API. Polar is the merchant of record (handles global tax), generates and
 *              emails keys, enforces the device activation limit, and revokes access on
 *              refunds. No server of our own required.
 *
 * Design rules:
 *   - Never brick a paying customer. Being offline must never lock the app; only an
 *     explicit "not valid" answer from the provider downgrades.
 *   - The licence key is stored encrypted via safeStorage (OS keychain) where available.
 */

// ---------------------------------------------------------------------------
// Offline key verification keypair. The matching private key lives at
// ~/.sublocal-license/private.pem and must never be committed or shipped.
// ---------------------------------------------------------------------------
const PUBLIC_KEY_B64 = 'MCowBQYDK2VwAyEAgeLAgnviCLRXLaIey4Np5lnU29OjOFvI5VSrx38iJyM='

// ---------------------------------------------------------------------------
// ⚙️  CONFIGURE ME  —  paste your Polar details here after creating your store.
//     Everything below is public information (it is sent by the app to Polar),
//     so it is safe to ship inside the build.
// ---------------------------------------------------------------------------
/** Polar → Settings → Identifiers → Organization ID */
const POLAR_ORGANIZATION_ID = process.env.SUBLOCAL_POLAR_ORGANIZATION_ID || '2917fbb2-c55b-4bef-90fa-1c391c12abe4'
/**
 * Polar → Catalog → Benefits → your License Keys benefit → ID.
 *
 * Used only to decide whether Polar is configured. It is deliberately NOT sent when
 * validating a key, so keys from any of your products — e.g. the monthly plan and the
 * lifetime plan, which have separate benefits — all unlock the same app. (Polar's
 * benefit_id filter exists to stop a key for one product unlocking a *different*
 * product; here every product unlocks this app, so the filter is not wanted.)
 */
const POLAR_BENEFIT_ID = process.env.SUBLOCAL_POLAR_BENEFIT_ID || '6d9cdfce-b2fc-46bf-b4fd-c2b9e56b62cb'
/** Lifetime / one-off checkout link (Product → Share → Copy checkout link) */
const CHECKOUT_URL =
  process.env.SUBLOCAL_CHECKOUT_URL || 'https://buy.polar.sh/polar_cl_yGLE4fg5aWNjL6kOnP7repeHE0uEeVkKh70YA05wWzk'
/** Price shown for the one-off option. Keep this in sync with your Polar product. */
const PRICE_LABEL = process.env.SUBLOCAL_PRICE_LABEL || 'A$99.99'
/**
 * Optional monthly subscription checkout link. Leave empty to show only the one-off
 * option. Set this once the monthly product exists in Polar.
 */
const CHECKOUT_URL_MONTHLY =
  process.env.SUBLOCAL_CHECKOUT_URL_MONTHLY ||
  'https://buy.polar.sh/polar_cl_IS0VItKuVhmGkqjDEzAWaOgqAPumsl7KCeBk82nyFfD'
const PRICE_LABEL_MONTHLY = process.env.SUBLOCAL_PRICE_LABEL_MONTHLY || 'A$4.99/month'

/** Polar API host. Use https://sandbox-api.polar.sh while testing. */
const POLAR_API = process.env.SUBLOCAL_POLAR_API || 'https://api.polar.sh'
const POLAR_VERSION = process.env.SUBLOCAL_POLAR_VERSION || '2026-10'

/**
 * The licence generation this build belongs to. Bump it when you ship a *paid* major
 * release: existing licences stop validating and customers need an upgrade key.
 * Deliberately independent of the app version so 0.x/1.x releases can all be "v1".
 */
const LICENSE_MAJOR = Number(process.env.SUBLOCAL_LICENSE_MAJOR || 1)

/** Re-check a provider licence at most this often (opportunistic, needs internet). */
const REVALIDATE_AFTER_DAYS = 3

const POLAR_CONFIGURED = Boolean(POLAR_ORGANIZATION_ID && POLAR_BENEFIT_ID)
const CONFIGURED_PROVIDER: LicenseProvider = POLAR_CONFIGURED ? 'polar' : 'offline'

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
  /** Set when the provider explicitly said the key is no longer valid. */
  invalid?: boolean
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
  const path = storePath()
  try {
    const raw = await readFile(path, 'utf8')
    const parsed = JSON.parse(raw) as Partial<Store>
    cache = {
      installId: parsed.installId || randomUUID(),
      trialMinutesUsed: typeof parsed.trialMinutesUsed === 'number' ? parsed.trialMinutesUsed : 0,
      license: parsed.license
    }
  } catch (err) {
    // A missing file is normal on first run. A file we cannot parse means the store
    // was damaged — keep a copy so a customer's licence can be recovered by hand,
    // then start fresh.
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      await rename(path, `${path}.corrupt-${Date.now()}`).catch(() => {})
      console.error('Licence store could not be read; starting a fresh one:', err)
    }
    cache = { installId: randomUUID(), trialMinutesUsed: 0 }
    await save()
  }
  return cache
}

async function save(): Promise<void> {
  if (!cache) return
  const path = storePath()
  await mkdir(dirname(path), { recursive: true })
  // Write to a temp file then rename it into place: rename is atomic, so a crash or
  // power loss can never leave a half-written store (which would lose the licence
  // and reset the trial).
  const tmp = `${path}.tmp`
  await writeFile(tmp, JSON.stringify(cache, null, 2), 'utf8')
  await rename(tmp, path)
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

// ---------------------------------------------------------------------------
// Offline signed keys
// ---------------------------------------------------------------------------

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
  if (payload.maj != null && LICENSE_MAJOR > payload.maj) {
    return {
      ok: false,
      error: `This licence covers v${payload.maj}.x — an upgrade is needed for this release.`
    }
  }
  return { ok: true, payload }
}

// ---------------------------------------------------------------------------
// Polar (public customer-portal licence API — no access token, safe to ship)
// ---------------------------------------------------------------------------

interface PolarResponse {
  status: number
  data: any
  raw?: string
  networkError?: boolean
}

async function polarRequest(
  path: string,
  body: Record<string, unknown>,
  withVersion: boolean
): Promise<PolarResponse> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    }
    if (withVersion && POLAR_VERSION) headers['Polar-Version'] = POLAR_VERSION
    const res = await fetch(`${POLAR_API}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    })
    const text = await res.text()
    let data: unknown = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }
    return { status: res.status, data, raw: text }
  } catch {
    return { status: 0, data: null, networkError: true }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * POST to Polar. If the pinned API version is rejected we retry once without the header
 * so an API-version change on Polar's side can never break activation outright.
 */
async function polarPost(path: string, body: Record<string, unknown>): Promise<PolarResponse> {
  const first = await polarRequest(path, body, true)
  if (first.status === 400 && POLAR_VERSION && /version/i.test(first.raw ?? '')) {
    return polarRequest(path, body, false)
  }
  return first
}

function deviceLabel(): string {
  try {
    return `${hostname()}`.slice(0, 60) || 'SubLocal device'
  } catch {
    return 'SubLocal device'
  }
}

function polarConditions(): Record<string, unknown> {
  return { major_version: LICENSE_MAJOR }
}

function polarErrorMessage(data: any, fallback: string): string {
  return typeof data?.detail === 'string' ? data.detail : typeof data?.error === 'string' ? data.error : fallback
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

function computeState(store: Store, opts: { stale?: boolean; message?: string } = {}): LicenseState {
  const trialLeft = Math.max(0, TRIAL_MINUTES - store.trialMinutesUsed)
  // Display maths: round the *remaining* minutes up and derive "used" from it, so the
  // two always sum to the limit and "0 left" lines up exactly with being blocked. A
  // plain round() could show "0 minutes left" while transcription was still allowed.
  const trialMinutesLeft = Math.ceil(trialLeft)
  const trialMinutesUsed = Math.max(0, TRIAL_MINUTES - trialMinutesLeft)
  const lic = store.license
  const base = {
    key: null as string | null,
    name: lic?.name ?? null,
    email: lic?.email ?? null,
    provider: (lic?.provider ?? 'none') as LicenseProvider,
    issuedAt: lic?.activatedAt ?? null,
    expiresAt: lic?.expiresAt ?? null,
    major: lic?.major ?? null,
    trialMinutesUsed,
    trialMinutesLimit: TRIAL_MINUTES,
    trialMinutesLeft,
    stale: opts.stale,
    message: opts.message
  }

  if (lic) {
    const key = decryptKey(lic)
    const expired = lic.expiresAt != null && lic.expiresAt < Date.now()
    const invalid = lic.invalid === true
    const status: LicenseStatus = invalid ? 'invalid' : expired ? 'expired' : 'licensed'
    const ok = !expired && !invalid
    return {
      ...base,
      key: key ? maskKey(key) : null,
      status,
      licensed: ok,
      canTranscribe: ok,
      message:
        opts.message ??
        (invalid
          ? 'This licence is no longer active (it may have been refunded or revoked).'
          : undefined)
    }
  }

  const status: LicenseStatus = trialLeft > 0 ? 'trial' : 'trial-exhausted'
  return { ...base, status, licensed: false, canTranscribe: trialLeft > 0 }
}

function maskKey(key: string): string {
  const parts = key.split('.')
  if (parts.length === 3) return `${parts[0]}.••••••••.${parts[2].slice(0, 4)}…`
  if (key.length > 8) return `${key.slice(0, 4)}…${key.slice(-4)}`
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
    providerConfigured: POLAR_CONFIGURED,
    checkoutUrl: CHECKOUT_URL,
    priceLabel: PRICE_LABEL,
    checkoutUrlMonthly: CHECKOUT_URL_MONTHLY,
    priceLabelMonthly: PRICE_LABEL_MONTHLY,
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

  // 1. Offline signed keys always verify locally, whatever the provider.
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

  // 2. Provider (Polar) key.
  if (POLAR_CONFIGURED) {
    const activated = await polarPost('/v1/customer-portal/license-keys/activate', {
      key,
      organization_id: POLAR_ORGANIZATION_ID,
      label: deviceLabel(),
      conditions: polarConditions()
    })

    if (activated.networkError) {
      return {
        ok: false,
        state: computeState(store),
        error: 'Could not reach the licence server. Check your connection and try again.'
      }
    }

    if (activated.status === 200 || activated.status === 201) {
      store.license = {
        ...encryptKey(key),
        provider: 'polar',
        instanceId: activated.data?.id,
        activatedAt: Date.now(),
        lastValidatedAt: Date.now(),
        major: LICENSE_MAJOR
      }
      await save()
      return { ok: true, state: computeState(store) }
    }

    // 403 usually means the benefit has no activation limit configured. Fall back to a
    // plain validation so the app still works without device counting.
    //
    // Send no `conditions` here: Polar ties conditions to the activation that recorded
    // them, and this path has no activation id. Sending them can make an otherwise
    // valid, activation-limit-free key (e.g. a subscription) fail to validate.
    if (activated.status === 403) {
      const validated = await polarPost('/v1/customer-portal/license-keys/validate', {
        key,
        organization_id: POLAR_ORGANIZATION_ID
      })
      if (validated.status === 200) {
        store.license = {
          ...encryptKey(key),
          provider: 'polar',
          activatedAt: Date.now(),
          lastValidatedAt: Date.now(),
          major: LICENSE_MAJOR
        }
        await save()
        return { ok: true, state: computeState(store) }
      }
      return {
        ok: false,
        state: computeState(store),
        error: polarErrorMessage(validated.data, 'This licence key is not valid.')
      }
    }

    return {
      ok: false,
      state: computeState(store),
      error: polarErrorMessage(
        activated.data,
        activated.status === 404 ? 'This licence key is not valid.' : 'Activation was refused.'
      )
    }
  }

  return { ok: false, state: computeState(store), error: offline.error ?? 'This licence key is not valid.' }
}

export async function deactivate(): Promise<LicenseState> {
  const store = await load()
  const lic = store.license
  if (lic?.provider === 'polar' && lic.instanceId) {
    const key = decryptKey(lic)
    if (key) {
      await polarPost('/v1/customer-portal/license-keys/deactivate', {
        key,
        organization_id: POLAR_ORGANIZATION_ID,
        activation_id: lic.instanceId
      })
    }
  }
  store.license = undefined
  await save()
  return computeState(store)
}

/**
 * Re-check a Polar licence. Network failures keep the current status — only an explicit
 * 404 from Polar downgrades. One-time licences are perpetual, so we never lock someone
 * out just for being offline.
 */
export async function refresh(): Promise<LicenseState> {
  const store = await load()
  const lic = store.license
  if (!lic || lic.provider !== 'polar' || !POLAR_CONFIGURED) return computeState(store)

  const key = decryptKey(lic)
  if (!key) {
    store.license = undefined
    await save()
    return computeState(store)
  }

  const ageDays = (Date.now() - lic.lastValidatedAt) / 86400000
  if (ageDays < REVALIDATE_AFTER_DAYS) return computeState(store)

  const body: Record<string, unknown> = { key, organization_id: POLAR_ORGANIZATION_ID }
  // Conditions must match the activation that recorded them, so only send them with
  // the activation id. Keys activated without an id (no activation limit) validate
  // with just the key and organisation.
  if (lic.instanceId) {
    body.activation_id = lic.instanceId
    body.conditions = polarConditions()
  }

  const res = await polarPost('/v1/customer-portal/license-keys/validate', body)

  if (res.status === 200) {
    lic.lastValidatedAt = Date.now()
    lic.invalid = false
    await save()
    return computeState(store)
  }

  if (res.status === 404) {
    lic.invalid = true
    await save()
    return computeState(store)
  }

  // Network problem or server error — keep working, flag it.
  return computeState(store, { stale: true, message: 'Offline — your licence will be re-checked when you reconnect.' })
}
