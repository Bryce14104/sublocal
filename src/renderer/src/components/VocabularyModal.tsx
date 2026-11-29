import { useEffect, useRef, useState } from 'react'
import type * as React from 'react'
import Modal from './Modal'

interface Props {
  value: string
  hasSegments: boolean
  onSave: (v: string) => void
  onApply: (v: string) => number
  onClose: () => void
}

const EXAMPLE = `SubLocal, Kubernetes, kubectl, PostgreSQL, GraphQL, gRPC, Vite, OAuth
sub local => SubLocal
get hub => GitHub`

export default function VocabularyModal({ value, hasSegments, onSave, onApply, onClose }: Props): React.JSX.Element {
  const [text, setText] = useState(value)
  const [msg, setMsg] = useState<string | null>(null)
  const msgTimer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (msgTimer.current !== null) window.clearTimeout(msgTimer.current)
    },
    []
  )

  const apply = (): void => {
    onSave(text)
    const n = onApply(text)
    setMsg(n ? `Fixed ${n} segment${n === 1 ? '' : 's'}` : 'No corrections needed')
    if (msgTimer.current !== null) window.clearTimeout(msgTimer.current)
    msgTimer.current = window.setTimeout(() => setMsg(null), 4000)
  }

  return (
    <Modal
      title="Custom vocabulary"
      subtitle="Names, brands and jargon. Terms are enforced in the final transcript — not just hinted to the model."
      onClose={onClose}
      width={600}
      footer={
        <>
          <span className="find-msg">{msg}</span>
          <div className="modal-foot-actions">
            <button className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            {hasSegments && (
              <button className="btn-ghost" onClick={apply} title="Apply to the transcript you already have">
                Apply to transcript
              </button>
            )}
            <button
              className="btn-primary"
              onClick={() => {
                onSave(text)
                onClose()
              }}
            >
              Save
            </button>
          </div>
        </>
      }
    >
      <textarea
        className="vocab-input"
        value={text}
        rows={8}
        spellCheck={false}
        placeholder={`One per line or comma separated, e.g.\n${EXAMPLE}`}
        onChange={(e) => setText(e.target.value)}
      />

      <div className="vocab-hint dim">
        <strong>How it works.</strong> Each term is spelled exactly as you type it (so <em>github</em> becomes{' '}
        <em>GitHub</em>). Near-misses are matched automatically — <em>kubernets</em> → <em>Kubernetes</em>,{' '}
        <em>postgres</em> → <em>PostgreSQL</em>. For a guaranteed fix, add an explicit rule with{' '}
        <code>heard =&gt; Correct</code>.
      </div>
      <button className="chip" onClick={() => setText(EXAMPLE)} style={{ marginTop: 10 }}>
        Use example
      </button>
    </Modal>
  )
}
