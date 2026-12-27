export const GRADIENT_WAVES_TARGET_FPS = 30;
export const GRADIENT_WAVES_FRAME_INTERVAL_MS = 1000 / GRADIENT_WAVES_TARGET_FPS;

export interface GradientWavesSettings {
  backgroundAnimation: string | null;
  performanceMode: string | null;
  prefersReducedMotion: boolean;
  /**
   * False when the current surface itself should stay static by default,
   * such as while a student is actively answering quiz questions.
   */
  animationRequested?: boolean;
}

/**
 * The animated background is decorative, so every explicit user signal to
 * reduce motion or save power wins over the visual effect.
 */
export function shouldAnimateGradientWaves(settings: GradientWavesSettings): boolean {
  return (
    settings.animationRequested !== false &&
    settings.backgroundAnimation !== 'false' &&
    settings.performanceMode !== 'power-save' &&
    !settings.prefersReducedMotion
  );
}

/**
 * A slow, blurred ambient shader does not need one fragment per physical
 * pixel. Rendering below CSS resolution cuts the raymarching work sharply
 * while the browser upscale keeps the waves visually smooth.
 */
export function getGradientWavesDpr(viewportWidth: number, devicePixelRatio = 1): number {
  const cap = viewportWidth < 768 ? 0.5 : 0.65;
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(dpr, cap);
}

export function shouldRenderGradientWavesFrame(
  lastRenderedAt: number,
  now: number,
  frameIntervalMs = GRADIENT_WAVES_FRAME_INTERVAL_MS
): boolean {
  return lastRenderedAt <= 0 || now - lastRenderedAt >= frameIntervalMs;
}
