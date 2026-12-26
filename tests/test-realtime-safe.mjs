import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = mkdtempSync(join(tmpdir(), 'chameleon-realtime-safe-'))

try {
  // CSP regression: Realtime needs the wss scheme explicitly; https: and
  // https://*.supabase.co do not cover the WebSocket in Firefox.
  const nextConfig = readFileSync(join(repoRoot, 'next.config.js'), 'utf8')
  const connectSrc = nextConfig.match(/"connect-src ([^"]+)"/)?.[1] ?? ''
  assert.ok(
    connectSrc.split(/\s+/).includes('wss://*.supabase.co'),
    'connect-src must allow wss://*.supabase.co for Supabase Realtime'
  )
  assert.ok(
    !connectSrc.split(/\s+/).includes('wss:'),
    'connect-src must not allow every wss host'
  )

  execFileSync(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(repoRoot, 'src', 'lib', 'realtime-safe.ts'),
      '--outDir', outputDir,
      '--module', 'commonjs',
      '--target', 'es2022',
      '--moduleResolution', 'node',
      '--esModuleInterop',
      '--skipLibCheck',
    ],
    { cwd: repoRoot, stdio: 'inherit' },
  )

  const require = createRequire(import.meta.url)
  const { subscribeRealtimeSafely } = require(join(outputDir, 'realtime-safe.js'))

  // Success path returns the channel untouched.
  const fakeChannel = { topic: 'notifications-test' }
  assert.equal(
    subscribeRealtimeSafely('test', () => fakeChannel),
    fakeChannel,
    'successful subscribe returns the channel'
  )

  // Firefox + CSP-blocked WebSocket: subscribe throws synchronously.
  // It must be contained (null channel) so polling fallback keeps running
  // instead of crashing the root provider / page.
  const warnings = []
  const originalWarn = console.warn
  console.warn = (...args) => warnings.push(args)
  let pollTicks = 0
  try {
    const channel = subscribeRealtimeSafely('notifications', () => {
      throw new Error('WebSocket not available: blocked by CSP')
    })
    assert.equal(channel, null, 'throwing subscribe yields null, not a crash')
    // Simulate the caller continuing: its 30s poll interval is unaffected.
    pollTicks += 1
  } finally {
    console.warn = originalWarn
  }
  assert.equal(pollTicks, 1, 'caller fallback continues after realtime failure')
  assert.equal(warnings.length, 1, 'failure is logged once as a warning')
  assert.match(String(warnings[0][0]), /notifications unavailable/)

  console.log('realtime-safe tests passed')
} finally {
  rmSync(outputDir, { recursive: true, force: true })
}
