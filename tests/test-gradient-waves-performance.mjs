import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = mkdtempSync(join(tmpdir(), 'chameleon-gradient-waves-'))

try {
  execFileSync(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(repoRoot, 'src', 'lib', 'gradient-waves-performance.ts'),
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
  const {
    GRADIENT_WAVES_FRAME_INTERVAL_MS,
    getGradientWavesDpr,
    shouldAnimateGradientWaves,
    shouldRenderGradientWavesFrame,
  } = require(join(outputDir, 'gradient-waves-performance.js'))

  const enabled = {
    backgroundAnimation: 'true',
    performanceMode: 'performance',
    prefersReducedMotion: false,
  }
  assert.equal(shouldAnimateGradientWaves(enabled), true)
  assert.equal(
    shouldAnimateGradientWaves({ ...enabled, backgroundAnimation: 'false' }),
    false,
    'animated-background off must stop WebGL'
  )
  assert.equal(
    shouldAnimateGradientWaves({ ...enabled, performanceMode: 'power-save' }),
    false,
    'power-save must stop WebGL'
  )
  assert.equal(
    shouldAnimateGradientWaves({ ...enabled, prefersReducedMotion: true }),
    false,
    'reduced motion must stop WebGL'
  )
  assert.equal(
    shouldAnimateGradientWaves({ ...enabled, animationRequested: false }),
    false,
    'active solving must stay static even without power-save'
  )
  assert.equal(
    shouldAnimateGradientWaves({ ...enabled, animationRequested: true }),
    true,
    'intro/result/review may animate when settings allow it'
  )
  assert.equal(
    shouldAnimateGradientWaves({
      backgroundAnimation: null,
      performanceMode: null,
      prefersReducedMotion: false,
    }),
    true,
    'unset settings keep the normal animated look'
  )

  assert.equal(getGradientWavesDpr(1440, 2), 0.65)
  assert.equal(getGradientWavesDpr(390, 3), 0.5)
  assert.equal(getGradientWavesDpr(1440, 0.5), 0.5)
  assert.equal(getGradientWavesDpr(1440, Number.NaN), 0.65)

  assert.ok(Math.abs(GRADIENT_WAVES_FRAME_INTERVAL_MS - 1000 / 30) < 0.001)
  assert.equal(shouldRenderGradientWavesFrame(0, 100), true)
  assert.equal(shouldRenderGradientWavesFrame(100, 116), false)
  assert.equal(shouldRenderGradientWavesFrame(100, 134), true)

  console.log('gradient-waves performance tests passed')
} finally {
  rmSync(outputDir, { recursive: true, force: true })
}
