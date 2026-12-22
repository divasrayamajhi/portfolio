/**
 * Smooth inertial scroll controller + coordinated programmatic smooth scrolling.
 * - Uses requestAnimationFrame exponential damping for silky desktop wheel gliding.
 * - Automatically yields to touch devices, prefers-reduced-motion, scrollable modals,
 *   textareas/selects, and iframes (such as the inbuilt PDF viewer).
 */

let targetScrollY = 0;
let currentScrollY = 0;
let rafId: number | null = null;
let isAnimating = false;
let isEnabled = false;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getMaxScrollY(): number {
  return Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight
  );
}

function hasScrollableAncestor(target: EventTarget | null, deltaY: number): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (
      node.tagName === 'IFRAME' ||
      node.tagName === 'TEXTAREA' ||
      node.tagName === 'SELECT'
    ) {
      return true;
    }
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const isScrollable = overflowY === 'auto' || overflowY === 'scroll';
    if (isScrollable && node.scrollHeight > node.clientHeight + 2) {
      const canScrollUp = deltaY < 0 && node.scrollTop > 0;
      const canScrollDown =
        deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1;
      if (canScrollUp || canScrollDown) {
        return true;
      }
      // Inside a dialog/modal container, never scroll the background page
      if (node.closest('[role="dialog"]')) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function stepScroll() {
  if (!isEnabled) {
    isAnimating = false;
    rafId = null;
    return;
  }

  const maxScroll = getMaxScrollY();
  targetScrollY = Math.max(0, Math.min(maxScroll, targetScrollY));

  const diff = targetScrollY - currentScrollY;
  if (Math.abs(diff) < 0.45) {
    currentScrollY = targetScrollY;
    window.scrollTo(0, Math.round(currentScrollY));
    isAnimating = false;
    rafId = null;
    return;
  }

  // Smooth cinematic damping (responsive yet velvety)
  currentScrollY += diff * 0.11;
  window.scrollTo(0, currentScrollY);
  rafId = window.requestAnimationFrame(stepScroll);
}

function startAnimation() {
  if (isAnimating) return;
  isAnimating = true;
  rafId = window.requestAnimationFrame(stepScroll);
}

function handleWheel(e: WheelEvent) {
  if (!isEnabled) return;
  // Never hijack pinch-to-zoom or horizontal trackpad swipes
  if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    return;
  }
  if (hasScrollableAncestor(e.target, e.deltaY)) {
    return;
  }

  e.preventDefault();

  let delta = e.deltaY;
  if (e.deltaMode === 1) {
    delta *= 36;
  } else if (e.deltaMode === 2) {
    delta *= window.innerHeight * 0.85;
  }

  // Gentle multiplier for natural smooth momentum
  const clampedDelta = Math.max(-240, Math.min(240, delta * 1.05));

  if (!isAnimating) {
    currentScrollY = window.scrollY;
    targetScrollY = window.scrollY;
  }

  targetScrollY = Math.max(0, Math.min(getMaxScrollY(), targetScrollY + clampedDelta));
  startAnimation();
}

function handleNativeScroll() {
  // Keep target synced when user drags scrollbar, uses keyboard, or touches screen
  if (!isAnimating) {
    currentScrollY = window.scrollY;
    targetScrollY = window.scrollY;
  }
}

function handleKeyOrPointerInterrupt() {
  if (isAnimating) {
    targetScrollY = window.scrollY;
    currentScrollY = window.scrollY;
    isAnimating = false;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }
}

export function enableSmoothScroll(): () => void {
  if (typeof window === 'undefined') return () => {};
  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!isFinePointer || prefersReducedMotion()) {
    return () => {};
  }

  isEnabled = true;
  currentScrollY = window.scrollY;
  targetScrollY = window.scrollY;

  window.addEventListener('wheel', handleWheel, { passive: false });
  window.addEventListener('scroll', handleNativeScroll, { passive: true });
  window.addEventListener('mousedown', handleKeyOrPointerInterrupt, { passive: true });
  window.addEventListener('touchstart', handleKeyOrPointerInterrupt, { passive: true });

  return () => {
    isEnabled = false;
    isAnimating = false;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('wheel', handleWheel);
    window.removeEventListener('scroll', handleNativeScroll);
    window.removeEventListener('mousedown', handleKeyOrPointerInterrupt);
    window.removeEventListener('touchstart', handleKeyOrPointerInterrupt);
  };
}

export function smoothScrollToY(y: number) {
  if (typeof window === 'undefined') return;
  const clamped = Math.max(0, Math.min(getMaxScrollY(), y));

  if (prefersReducedMotion()) {
    window.scrollTo({ top: clamped, behavior: 'auto' });
    return;
  }

  if (isEnabled) {
    currentScrollY = window.scrollY;
    targetScrollY = clamped;
    startAnimation();
    return;
  }

  window.scrollTo({ top: clamped, behavior: 'smooth' });
}

export function smoothScrollToSection(sectionId: string, offsetPx = 68) {
  if (typeof window === 'undefined') return;
  const el = document.getElementById(sectionId);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - offsetPx;
  smoothScrollToY(top);
}
