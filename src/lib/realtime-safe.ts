/**
 * Realtime is an enhancement, never a prerequisite for rendering the app.
 *
 * Some browsers (notably Firefox when CSP blocks the WebSocket) throw
 * synchronously from channel.subscribe() instead of reporting the failure
 * through the subscribe callback. Contain that throw so callers can keep
 * their polling / manual-refresh fallback and the page stays usable.
 */
export function subscribeRealtimeSafely<T>(label: string, setup: () => T): T | null {
  try {
    return setup()
  } catch (error) {
    console.warn(`[realtime] ${label} unavailable; continuing without live updates.`, error)
    return null
  }
}
