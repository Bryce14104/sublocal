import { useEffect, useState } from 'react'
import type * as React from 'react'
import type { LicenseConfig, LicenseState } from '@shared/types'
import Modal from './Modal'

interface Props {
  state: LicenseState
  config: LicenseConfig | null
  onClose: () => void
  onActivate: (key: string) => Promise<string | null>
  onDeactivate: () => void
  onBuy: (plan: 'monthly' | 'lifetime') => void
}

export default function LicenseModal({
  state,
  config,
  onClose,
  onActivate,
  onDeactivate,
  onBuy
}: Props): React.JSX.Element {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [current, setCurrent] = useState(state)

  useEffect(() => setCurrent(state), [state])

  const submit = async (): Promise<void> => {
    if (!key.trim()) return
    setBusy(true)
    setError(null)
    const err = await onActivate(key.trim())
    setBusy(false)
    if (err) setError(err)
    else setKey('')
  }

  const price = config?.priceLabel ?? 'A$99.99'
  const monthlyPrice = config?.priceLabelMonthly ?? ''
  const canSubscribe = Boolean(config?.checkoutUrlMonthly)
  const canBuy = Boolean(config?.checkoutUrl)
  const providerName =
    current.provider === 'polar' ? 'Polar' : current.provider === 'offline' ? 'Offline key' : '—'
  const trialPct =
    current.trialMinutesLimit > 0
      ? Math.min(100, (current.trialMinutesUsed / current.trialMinutesLimit) * 100)
      : 0

  return (
    <Modal
      title="Licence"
      subtitle="One-time purchase. All v1.x updates included."
      onClose={onClose}
      width={560}
      footer={
        <div className="modal-foot-actions">
          <button className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      }
    >
      {current.licensed ? (
        <div className="license-active">
          <div className="license-badge">✓ Licensed</div>
          <div className="license-detail">
            <div>
              <span className="dim">Licence key</span>
              <code>{current.key ?? '—'}</code>
            </div>
            {current.name && (
              <div>
                <span className="dim">Licensed to</span>
                <strong>{current.name}</strong>
              </div>
            )}
            <div>
              <span className="dim">Source</span>
              <strong>{providerName}</strong>
            </div>
            {current.expiresAt && (
              <div>
                <span className="dim">Expires</span>
                <strong>{new Date(current.expiresAt).toLocaleDateString()}</strong>
              </div>
            )}
            {current.major != null && (
              <div>
                <span className="dim">Covers</span>
                <strong>v{current.major}.x</strong>
              </div>
            )}
          </div>
          {current.message && <div className="license-note">{current.message}</div>}
          <button className="chip chip-danger" onClick={onDeactivate} style={{ marginTop: 14 }}>
            Deactivate on this device
          </button>
        </div>
      ) : (
        <>
          <div className="trial-block">
            <div className="trial-row">
              <span>Free trial</span>
              <span className="dim">
                {current.trialMinutesLeft} of {current.trialMinutesLimit} minutes left
              </span>
            </div>
            <div className="trial-track">
              <div className="trial-fill" style={{ width: `${100 - trialPct}%` }} />
            </div>
            {current.status === 'trial-exhausted' && (
              <div className="license-note">
                Your free minutes are used up. Enter a licence key to keep transcribing — your existing
                transcripts are untouched.
              </div>
            )}
          </div>

          <label className="field license-field">
            <span>Licence key</span>
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder="SUBL1.…"
              spellCheck={false}
            />
          </label>
          {error && <div className="license-error">{error}</div>}
          <div className="license-actions">
            <button className="btn-primary" onClick={submit} disabled={busy || !key.trim()}>
              {busy ? 'Activating…' : 'Activate'}
            </button>
          </div>

          {canBuy ? (
            <div className="buy-block">
              <div className="buy-title">Don&apos;t have a key yet?</div>
              <div className="buy-options">
                {canSubscribe && (
                  <button className="buy-option" onClick={() => onBuy('monthly')}>
                    <span className="buy-option-head">
                      <span className="buy-option-name">Monthly</span>
                      <span className="buy-option-price">{monthlyPrice}</span>
                    </span>
                    <span className="buy-option-note">Cancel anytime</span>
                  </button>
                )}
                <button className="buy-option buy-option-best" onClick={() => onBuy('lifetime')}>
                  <span className="buy-option-head">
                    <span className="buy-option-name">
                      Lifetime {canSubscribe && <span className="buy-badge">Best value</span>}
                    </span>
                    <span className="buy-option-price">{price}</span>
                  </span>
                  <span className="buy-option-note">Pay once · all v1.x updates · 3 devices</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="license-note">
              Checkout isn&apos;t configured in this build yet. If you have a key, enter it above.
            </div>
          )}
          <p className="license-fineprint dim">
            Activation works offline and never sends your audio anywhere. A purchased key can be used on up
            to 3 devices.
            {config?.provider === 'offline' ? ' Keys are verified locally.' : ''}
          </p>
        </>
      )}
    </Modal>
  )
}
