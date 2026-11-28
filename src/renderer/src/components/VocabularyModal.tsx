import { useState } from 'react'
import type * as React from 'react'
import Modal from './Modal'

interface Props {
  value: string
  onSave: (v: string) => void
  onClose: () => void
}

const EXAMPLE =
  'Kubernetes, kubectl, PostgreSQL, GraphQL, gRPC, Chakra, Vite, Tauri, SubLocal, Bryce, CI/CD, OAuth'

export default function VocabularyModal({ value, onSave, onClose }: Props): React.JSX.Element {
  const [text, setText] = useState(value)

  return (
    <Modal
      title="Custom vocabulary"
      subtitle="Names, acronyms and jargon you want spelled correctly. Used as a prompt to guide the model."
      onClose={onClose}
      width={560}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            onClick={() => {
              onSave(text)
              onClose()
            }}
          >
            Save
          </button>
        </>
      }
    >
      <textarea
        className="vocab-input"
        value={text}
        rows={7}
        spellCheck={false}
        placeholder={`e.g. ${EXAMPLE}`}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="vocab-hint dim">
        Separate terms with commas or write a short sentence. Keep it under ~200 words; the model uses it as
        context, not a strict rule.
      </div>
      <button className="chip" onClick={() => setText(EXAMPLE)} style={{ marginTop: 10 }}>
        Use example
      </button>
    </Modal>
  )
}
