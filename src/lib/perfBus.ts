import { AccessibilityInfo } from 'react-native';

type ScrollListener = (scrolling: boolean) => void;

let scrollingNow = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
const scrollListeners = new Set<ScrollListener>();

let reduceMotionCached = false;
let reduceMotionInit = false;

export function isListScrolling(): boolean {
  return scrollingNow;
}

/**
 * Signals that a high-frequency FlatList scroll is active so heavy JS-driven decorative
 * animations (TitleFx per-letter waves, Shimeji ticks) pause cleanly during flings and
 * resume 220ms after momentum settles.
 */
export function notifyScrollActive(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (!scrollingNow) {
    scrollingNow = true;
    scrollListeners.forEach((cb) => cb(true));
  }
}

export function notifyScrollIdle(delayMs = 220): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (scrollingNow) {
      scrollingNow = false;
      scrollListeners.forEach((cb) => cb(false));
    }
  }, delayMs);
}

export function subscribeScrollState(cb: ScrollListener): () => void {
  scrollListeners.add(cb);
  return () => {
    scrollListeners.delete(cb);
  };
}

export function isReducedMotionPreferred(): boolean {
  if (!reduceMotionInit) {
    reduceMotionInit = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((val: boolean) => {
        reduceMotionCached = Boolean(val);
      })
      .catch(() => {});
    AccessibilityInfo.addEventListener?.('reduceMotionChanged', (val: boolean) => {
      reduceMotionCached = Boolean(val);
    });
  }
  return reduceMotionCached;
}
