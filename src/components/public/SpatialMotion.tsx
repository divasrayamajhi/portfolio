import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

/* ============================================================================
   Shared Scroll Parallax Engine (single batched rAF loop for 60fps smoothness)
   ============================================================================ */

interface ParallaxRegistration {
  el: HTMLElement;
  speed: number;
  maxShift: number;
  desktopOnly: boolean;
  scaleRange: number;
  currentY: number;
}

const registrations = new Set<ParallaxRegistration>();
let parallaxRafId: number | null = null;
let listenersAttached = false;

function isReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function updateParallaxFrames() {
  parallaxRafId = null;

  if (isReducedMotion()) {
    registrations.forEach((reg) => {
      reg.el.style.transform = '';
    });
    return;
  }

  const vh = window.innerHeight || 900;
  const vw = window.innerWidth || 1280;
  const isDesktop = vw >= 1024;
  let needsAnotherFrame = false;

  registrations.forEach((reg) => {
    if (reg.desktopOnly && !isDesktop) {
      if (reg.currentY !== 0) {
        reg.currentY = 0;
        reg.el.style.transform = '';
      }
      return;
    }

    const rect = reg.el.getBoundingClientRect();
    // Skip elements far outside the viewport
    if (rect.bottom < -vh * 0.6 || rect.top > vh * 1.6) {
      return;
    }

    // Normalized progress: -1 (below viewport) -> 0 (centered) -> +1 (above viewport)
    const center = rect.top + rect.height * 0.5;
    const progress = (vh * 0.5 - center) / (vh * 0.85);
    const clampedProgress = Math.max(-1.25, Math.min(1.25, progress));

    const targetY = Math.max(
      -reg.maxShift,
      Math.min(reg.maxShift, clampedProgress * reg.speed * 110)
    );

    // Subtle smoothing so parallax layers feel silky even during native jumps
    const delta = targetY - reg.currentY;
    if (Math.abs(delta) > 0.12) {
      reg.currentY += delta * 0.18;
      needsAnotherFrame = true;
    } else {
      reg.currentY = targetY;
    }

    const scaleOffset =
      reg.scaleRange > 0
        ? 1 + (1 - Math.min(1, Math.abs(clampedProgress))) * reg.scaleRange
        : 1;

    if (reg.scaleRange > 0) {
      reg.el.style.transform = `translate3d(0, ${reg.currentY.toFixed(2)}px, 0) scale(${scaleOffset.toFixed(4)})`;
    } else {
      reg.el.style.transform = `translate3d(0, ${reg.currentY.toFixed(2)}px, 0)`;
    }
  });

  if (needsAnotherFrame && registrations.size > 0) {
    parallaxRafId = window.requestAnimationFrame(updateParallaxFrames);
  }
}

function scheduleParallaxTick() {
  if (parallaxRafId !== null) return;
  parallaxRafId = window.requestAnimationFrame(updateParallaxFrames);
}

function attachGlobalParallaxListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  window.addEventListener('scroll', scheduleParallaxTick, { passive: true });
  window.addEventListener('resize', scheduleParallaxTick, { passive: true });
}

function detachGlobalParallaxListenersIfEmpty() {
  if (!listenersAttached || registrations.size > 0 || typeof window === 'undefined') {
    return;
  }
  listenersAttached = false;
  window.removeEventListener('scroll', scheduleParallaxTick);
  window.removeEventListener('resize', scheduleParallaxTick);
  if (parallaxRafId !== null) {
    window.cancelAnimationFrame(parallaxRafId);
    parallaxRafId = null;
  }
}

/* ============================================================================
   ParallaxLayer: Wraps any element to glide smoothly at a distinct depth speed
   ============================================================================ */

interface ParallaxLayerProps {
  children: ReactNode;
  speed?: number;
  maxShift?: number;
  desktopOnly?: boolean;
  scaleRange?: number;
  className?: string;
  style?: CSSProperties;
}

export function ParallaxLayer({
  children,
  speed = 0.25,
  maxShift = 42,
  desktopOnly = false,
  scaleRange = 0,
  className = '',
  style,
}: ParallaxLayerProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reg: ParallaxRegistration = {
      el,
      speed,
      maxShift,
      desktopOnly,
      scaleRange,
      currentY: 0,
    };

    registrations.add(reg);
    attachGlobalParallaxListeners();
    scheduleParallaxTick();

    return () => {
      registrations.delete(reg);
      el.style.transform = '';
      detachGlobalParallaxListenersIfEmpty();
    };
  }, [speed, maxShift, desktopOnly, scaleRange]);

  return (
    <div ref={ref} className={`parallax-layer ${className}`} style={style}>
      {children}
    </div>
  );
}

/* ============================================================================
   SpatialCard: Floating 3D interactive card with layered shadows, subtle
   specular rim, gentle cursor-reactive tilt, and soft ambient light sheen
   ============================================================================ */

interface SpatialCardProps {
  children: ReactNode;
  as?: 'div' | 'article' | 'blockquote' | 'section';
  className?: string;
  style?: CSSProperties;
  tiltMax?: number;
  liftPx?: number;
  interactive?: boolean;
  onClick?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  tabIndex?: number;
  role?: string;
  ariaLabel?: string;
  dataCursor?: string;
}

export function SpatialCard({
  children,
  as = 'div',
  className = '',
  style,
  tiltMax = 4.2,
  liftPx = 7,
  interactive = true,
  onClick,
  onKeyDown,
  tabIndex,
  role,
  ariaLabel,
  dataCursor,
}: SpatialCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  const canTilt = useCallback(() => {
    if (!interactive || typeof window === 'undefined') return false;
    if (isReducedMotion()) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, [interactive]);

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (!canTilt()) return;
      const el = cardRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;

      const rotateY = (px - 0.5) * (tiltMax * 2);
      const rotateX = (0.5 - py) * (tiltMax * 2);

      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }

      frameRef.current = window.requestAnimationFrame(() => {
        el.style.setProperty('--tilt-rx', `${rotateX.toFixed(2)}deg`);
        el.style.setProperty('--tilt-ry', `${rotateY.toFixed(2)}deg`);
        el.style.setProperty('--lift-y', `-${liftPx}px`);
        el.style.setProperty('--glow-x', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--glow-y', `${(py * 100).toFixed(1)}%`);
      });
    },
    [canTilt, tiltMax, liftPx]
  );

  const handleMouseEnter = useCallback(() => {
    if (!canTilt()) return;
    setIsHovered(true);
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--lift-y', `-${liftPx}px`);
    }
  }, [canTilt, liftPx]);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--tilt-rx', '0deg');
      el.style.setProperty('--tilt-ry', '0deg');
      el.style.setProperty('--lift-y', '0px');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  const Tag = as;

  return (
    <div className="spatial-perspective h-full">
      <Tag
        ref={cardRef as never}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        tabIndex={tabIndex}
        role={role}
        aria-label={ariaLabel}
        data-cursor={dataCursor}
        data-spatial-hovered={isHovered ? 'true' : 'false'}
        className={`spatial-card h-full ${className}`}
        style={style}
      >
        <span aria-hidden="true" className="spatial-card-sheen" />
        <span aria-hidden="true" className="spatial-card-rim" />
        {children}
      </Tag>
    </div>
  );
}

/* ============================================================================
   SpatialBackdrop: Subtle multi-plane ambient depth lighting that drifts
   slower than page content to evoke a deep 3D studio environment
   ============================================================================ */

export function SpatialBackdrop() {
  const layerARef = useRef<HTMLDivElement | null>(null);
  const layerBRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotion()) return;

    let raf: number | null = null;
    const syncBackdrop = () => {
      raf = null;
      const y = window.scrollY || 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, y / max);

      if (layerARef.current) {
        layerARef.current.style.transform = `translate3d(${(-ratio * 34).toFixed(1)}px, ${(-ratio * 140).toFixed(1)}px, 0)`;
      }
      if (layerBRef.current) {
        layerBRef.current.style.transform = `translate3d(${(ratio * 42).toFixed(1)}px, ${(ratio * 110).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (raf !== null) return;
      raf = window.requestAnimationFrame(syncBackdrop);
    };

    syncBackdrop();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf !== null) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
    >
      <div
        ref={layerARef}
        className="absolute -top-[18vh] -right-[10vw] w-[58vw] max-w-[780px] aspect-square rounded-full opacity-[0.09] blur-[120px] will-change-transform"
        style={{
          background:
            'radial-gradient(circle, var(--accent) 0%, var(--halo-mid) 45%, transparent 72%)',
        }}
      />
      <div
        ref={layerBRef}
        className="absolute top-[48vh] -left-[14vw] w-[52vw] max-w-[680px] aspect-square rounded-full opacity-[0.07] blur-[130px] will-change-transform"
        style={{
          background:
            'radial-gradient(circle, var(--halo-end) 0%, var(--accent) 42%, transparent 72%)',
        }}
      />
    </div>
  );
}
