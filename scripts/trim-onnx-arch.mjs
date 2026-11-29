/**
 * Remove the onnxruntime-node native binaries that don't belong to the architecture
 * being packaged.
 *
 * onnxruntime-node ships prebuilt runtimes for every platform *and* architecture in a
 * single npm package (roughly 40 MB per macOS/Windows arch). electron-builder can't tell
 * which one a given build needs, so each artifact ended up carrying ~100 MB of runtimes
 * for operating systems and CPUs it will never run on.
 *
 * Usage:
 *   node scripts/trim-onnx-arch.mjs <arm64|x64> [platform]
 *
 * Defaults to the host architecture and platform, so `npm run dist:mac` on an Apple
 * Silicon Mac trims the Intel runtime and vice versa.
 */
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

const keepArch = process.argv[2] || process.arch
const platform = process.argv[3] || process.platform
const dropArch = keepArch === 'arm64' ? 'x64' : 'arm64'

const PLATFORM_DIR = { darwin: 'darwin', win32: 'win32', linux: 'linux' }[platform]
if (!PLATFORM_DIR) {
  console.log(`trim-onnx-arch: unknown platform "${platform}", nothing to do`)
  process.exit(0)
}

/**
 * Find every installed onnxruntime-node package. It is usually nested under a
 * dependency (e.g. node_modules/@huggingface/transformers/node_modules/onnxruntime-node),
 * so we have to walk nested node_modules and scope directories.
 */
function findPackages(dir, depth = 0, found = []) {
  if (depth > 6) return found
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return found
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const full = join(dir, e.name)
    if (e.name === 'onnxruntime-node' && existsSync(join(full, 'bin'))) {
      found.push(full)
      continue
    }
    // A scope directory (@huggingface) holds packages; a package may hold nested modules.
    if (e.name.startsWith('@')) findPackages(full, depth + 1, found)
    const nested = join(full, 'node_modules')
    if (existsSync(nested)) findPackages(nested, depth + 1, found)
  }
  return found
}

const packages = findPackages(join(process.cwd(), 'node_modules'))
if (!packages.length) {
  console.log('trim-onnx-arch: no onnxruntime-node install found')
  process.exit(0)
}

let saved = 0
for (const pkg of packages) {
  const target = join(pkg, 'bin', 'napi-v6', PLATFORM_DIR, dropArch)
  if (!existsSync(target)) continue
  try {
    for (const f of readdirSync(target)) {
      try {
        saved += statSync(join(target, f)).size
      } catch {
        /* ignore */
      }
    }
    rmSync(target, { recursive: true, force: true })
    console.log(`trim-onnx-arch: removed ${PLATFORM_DIR}/${dropArch} from ${pkg.replace(process.cwd() + '/', '')}`)
  } catch (err) {
    console.warn(`trim-onnx-arch: could not remove ${target}: ${err.message}`)
  }
}

console.log(`trim-onnx-arch: keeping ${PLATFORM_DIR}/${keepArch}, freed ${(saved / 1048576).toFixed(1)} MB`)
