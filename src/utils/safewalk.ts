export type WatchMode = 'sos' | 'safewalk' | 'status';

export const WATCH_MODES: WatchMode[] = ['sos', 'safewalk', 'status'];

/**
 * Cycles to the next smartwatch screen mode when the physical crown button is pressed.
 */
export function getNextWatchMode(current: WatchMode): WatchMode {
  const idx = WATCH_MODES.indexOf(current);
  if (idx === -1) return 'sos';
  return WATCH_MODES[(idx + 1) % WATCH_MODES.length];
}

/**
 * Computes remaining whole seconds until expected arrival timestamp.
 */
export function getRemainingSeconds(expectedArrivalIso: string, nowMs: number = Date.now()): number {
  const targetMs = new Date(expectedArrivalIso).getTime();
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, Math.floor((targetMs - nowMs) / 1000));
}

/**
 * Formats remaining seconds into MM:SS clock string.
 */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
