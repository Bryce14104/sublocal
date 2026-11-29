#!/usr/bin/env node
/**
 * Issue a SubLocal licence key.
 *
 * Signs a licence payload with your Ed25519 private key. The app verifies it with the
 * public key embedded in src/main/license.ts, so keys work completely offline.
 *
 *   node scripts/make-license.mjs --name "Jane Doe" --email jane@example.com
 *   node scripts/make-license.mjs --name "Acme Ltd" --major 1 --expires 2027-01-01
 *
 * The private key defaults to ~/.sublocal-license/private.pem (override with --key).
 * NEVER commit or share the private key — anyone who has it can mint licences.
 */
import { createPrivateKey, sign, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function arg(name, fallback) {
  // Support both "--name value" and "--name=value".
  const pref = `--${name}=`
  const eq = process.argv.find((a) => a.startsWith(pref))
  if (eq) return eq.slice(pref.length)
  const i = process.argv.indexOf(`--${name}`)
  if (i === -1) return fallback
  const v = process.argv[i + 1]
  return v && !v.startsWith('--') ? v : true
}

const home = process.env.HOME || process.env.USERPROFILE || ''
const keyPath = arg('key', home ? join(home, '.sublocal-license', 'private.pem') : undefined)
if (!keyPath || keyPath === true) {
  console.error('Usage: node scripts/make-license.mjs [--key path] [--name N] [--email E] [--major 1] [--expires YYYY-MM-DD]')
  process.exit(1)
}

let privateKey
try {
  privateKey = createPrivateKey(readFileSync(keyPath, 'utf8'))
} catch (err) {
  console.error(`Could not read the private key at ${keyPath}`)
  console.error('Run the keygen step first (see README), or pass --key <path>.')
  process.exit(1)
}

const name = arg('name', undefined)
const email = arg('email', undefined)
const major = arg('major', 1)
const expires = arg('expires', undefined)
// A bare `--expires` with no date must not silently mint a never-expiring licence.
if (expires === true) {
  console.error('--expires needs a date, e.g. --expires 2027-01-01')
  process.exit(1)
}

const payload = {
  v: 1,
  id: String(arg('id', randomUUID().slice(0, 8))),
  iat: Math.floor(Date.now() / 1000),
  maj: Number(major) || 1,
  exp: expires && expires !== true ? Math.floor(Date.parse(String(expires)) / 1000) : null
}
if (name && name !== true) payload.n = String(name)
if (email && email !== true) payload.e = String(email)
if (Number.isNaN(payload.exp)) {
  console.error(`Could not parse --expires "${expires}" (use YYYY-MM-DD)`)
  process.exit(1)
}

const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
const signature = sign(null, Buffer.from(payloadB64, 'utf8'), privateKey).toString('base64url')
const key = `SUBL1.${payloadB64}.${signature}`

console.error('Licence issued:')
console.error(`  id       ${payload.id}`)
console.error(`  name     ${payload.n ?? '(none)'}`)
console.error(`  email    ${payload.e ?? '(none)'}`)
console.error(`  covers   v${payload.maj}.x`)
console.error(`  expires  ${payload.exp ? new Date(payload.exp * 1000).toISOString().slice(0, 10) : 'never (lifetime)'}`)
console.error('')
console.log(key)
