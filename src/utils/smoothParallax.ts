/**
 * Smooth inertial scroll controller + coordinated programmatic smooth scrolling.
 * - Calibrated for both discrete mouse wheels and high-frequency trackpads.
 * - Automatically yields to touch devices, prefers-reduced-motion, scrollable modals,
 *   form inputs, and iframes (such as the inbuilt PDF viewer).
 * - Exposes resetScrollInstant() so route transitions never fight active inertia.
 */

let targetScrollY = 0;
let currentScrollY = 0;
let rafId: number | null = null;
let isAnimating = false;
let isEnabled = false;
let activeDamping = 0.14;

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

function stopAnimation() {
  isAnimating = false;
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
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
    if (node.getAttribute('role') === 'dialog') {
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
    }
    node = node.parentElement;
  }
  return false;
}

function stepScroll() {
  if (!isEnabled) {
    stopAnimation();
    return;
  }

  const maxScroll = getMaxScrollY();
  targetScrollY = Math.max(0, Math.min(maxScroll, targetScrollY));

  const diff = targetScrollY - currentScrollY;
  if (Math.abs(diff) < 0.35) {
    currentScrollY = targetScrollY;
    window.scrollTo(0, Math.round(currentScrollY));
    stopAnimation();
    return;
  }

  currentScrollY += diff * activeDamping;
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
  if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    return;
  }
  if (hasScrollableAncestor(e.target, e.deltaY)) {
    return;
  }

  e.preventDefault();

  let delta = e.deltaY;
  if (e.deltaMode === 1) {
    delta *= 34;
  } else if (e.deltaMode === 2) {
    delta *= window.innerHeight * 0.85;
  }

  // Trackpads send smaller frequent deltas; use tighter damping so they stay responsive
  const isTrackpadLike = e.deltaMode === 0 && Math.abs(delta) < 42;
  activeDamping = isTrackpadLike ? 0.22 : 0.13;

  const clampedDelta = Math.max(-220, Math.min(220, delta));

  if (!isAnimating) {
    currentScrollY = window.scrollY;
    targetScrollY = window.scrollY;
  }

  targetScrollY = Math.max(0, Math.min(getMaxScrollY(), targetScrollY + clampedDelta));
  startAnimation();
}

function handleNativeScroll() {
  if (!isAnimating) {
    currentScrollY = window.scrollY;
    targetScrollY = window.scrollY;
  }
}

function handleInterrupt() {
  if (isAnimating) {
    stopAnimation();
    currentScrollY = window.scrollY;
    targetScrollY = window.scrollY;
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
  window.addEventListener('mousedown', handleInterrupt, { passive: true });
  window.addEventListener('touchstart', handleInterrupt, { passive: true });
  window.addEventListener('keydown', handleInterrupt, { passive: true });

  return () => {
    isEnabled = false;
    stopAnimation();
    window.removeEventListener('wheel', handleWheel);
    window.removeEventListener('scroll', handleNativeScroll);
    window.removeEventListener('mousedown', handleInterrupt);
    window.removeEventListener('touchstart', handleInterrupt);
    window.removeEventListener('keydown', handleInterrupt);
  };
}

export function resetScrollInstant(y = 0) {
  if (typeof window === 'undefined') return;
  stopAnimation();
  const clamped = Math.max(0, y);
  currentScrollY = clamped;
  targetScrollY = clamped;
  window.scrollTo({ top: clamped, behavior: 'instant' as ScrollBehavior });
}

export function smoothScrollToY(y: number) {
  if (typeof window === 'undefined') return;
  const clamped = Math.max(0, Math.min(getMaxScrollY(), y));

  if (prefersReducedMotion()) {
    resetScrollInstant(clamped);
    return;
  }

  if (isEnabled) {
    activeDamping = 0.12;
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
