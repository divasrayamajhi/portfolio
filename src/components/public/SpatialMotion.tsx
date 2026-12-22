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
   Shared Scroll Parallax Engine (feedback-free natural geometry + batched rAF)
   ============================================================================ */

interface ParallaxRegistration {
  el: HTMLElement;
  speed: number;
  maxShift: number;
  desktopOnly: boolean;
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
      if (reg.currentY !== 0) {
        reg.currentY = 0;
        reg.el.style.transform = '';
      }
    });
    return;
  }

  const vh = window.innerHeight || 900;
  const vw = window.innerWidth || 1280;
  const isDesktop = vw >= 1024;
  let needsAnotherFrame = false;

  // Batch DOM reads first to prevent layout thrashing
  const measurements: Array<{ reg: ParallaxRegistration; naturalTop: number; height: number }> = [];
  registrations.forEach((reg) => {
    if (reg.desktopOnly && !isDesktop) {
      if (reg.currentY !== 0) {
        reg.currentY = 0;
        reg.el.style.transform = '';
      }
      return;
    }
    const rect = reg.el.getBoundingClientRect();
    // Subtract currentY so transform never feeds back into its own measurement
    const naturalTop = rect.top - reg.currentY;
    if (naturalTop + rect.height < -vh * 0.6 || naturalTop > vh * 1.6) {
      return;
    }
    measurements.push({ reg, naturalTop, height: rect.height });
  });

  // Batch DOM writes
  for (let i = 0; i < measurements.length; i++) {
    const { reg, naturalTop, height } = measurements[i];
    const naturalCenter = naturalTop + height * 0.5;
    // -1 below viewport -> 0 centered -> +1 above viewport
    const progress = (vh * 0.5 - naturalCenter) / (vh * 0.9);
    const clampedProgress = Math.max(-1.15, Math.min(1.15, progress));

    // Negative sign so upper elements drift slightly up and lower elements drift
    // slightly down — creating airy depth separation without ever colliding rows
    const targetY = Math.max(
      -reg.maxShift,
      Math.min(reg.maxShift, -clampedProgress * reg.speed * 90)
    );

    const delta = targetY - reg.currentY;
    if (Math.abs(delta) > 0.08) {
      reg.currentY += delta * 0.16;
      needsAnotherFrame = true;
    } else {
      reg.currentY = targetY;
    }

    reg.el.style.transform = `translate3d(0, ${reg.currentY.toFixed(2)}px, 0)`;
  }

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
   ParallaxLayer: Smooth feedback-free scroll depth plane
   ============================================================================ */

interface ParallaxLayerProps {
  children: ReactNode;
  speed?: number;
  maxShift?: number;
  desktopOnly?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function ParallaxLayer({
  children,
  speed = 0.2,
  maxShift = 28,
  desktopOnly = false,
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
  }, [speed, maxShift, desktopOnly]);

  return (
    <div ref={ref} className={`parallax-layer ${className}`} style={style}>
      {children}
    </div>
  );
}

/* ============================================================================
   SpatialCard: Weighted, architectural floating card with smooth rAF-damped
   micro-tilt, neutral studio elevation shadows, and whisper-soft monochrome
   specular light (zero neon glow or plastic wobble)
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
  tiltMax = 2.1,
  liftPx = 5,
  interactive = true,
  onClick,
  onKeyDown,
  tabIndex,
  role,
  ariaLabel,
  dataCursor,
}: SpatialCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef({
    rx: 0,
    ry: 0,
    lift: 0,
    targetRx: 0,
    targetRy: 0,
    targetLift: 0,
    glowX: 50,
    glowY: 20,
    targetGlowX: 50,
    targetGlowY: 20,
  });
  const [isHovered, setIsHovered] = useState(false);

  const canTilt = useCallback(() => {
    if (!interactive || typeof window === 'undefined') return false;
    if (isReducedMotion()) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, [interactive]);

  const animateTilt = useCallback(() => {
    rafRef.current = null;
    const el = cardRef.current;
    if (!el) return;

    const s = stateRef.current;
    const ease = 0.14;

    s.rx += (s.targetRx - s.rx) * ease;
    s.ry += (s.targetRy - s.ry) * ease;
    s.lift += (s.targetLift - s.lift) * ease;
    s.glowX += (s.targetGlowX - s.glowX) * 0.18;
    s.glowY += (s.targetGlowY - s.glowY) * 0.18;

    const settled =
      Math.abs(s.targetRx - s.rx) < 0.015 &&
      Math.abs(s.targetRy - s.ry) < 0.015 &&
      Math.abs(s.targetLift - s.lift) < 0.04;

    if (settled) {
      s.rx = s.targetRx;
      s.ry = s.targetRy;
      s.lift = s.targetLift;
      s.glowX = s.targetGlowX;
      s.glowY = s.targetGlowY;
    }

    if (s.rx === 0 && s.ry === 0 && s.lift === 0) {
      // Clear transform completely at rest so text remains subpixel-crisp
      el.style.transform = '';
    } else {
      el.style.transform = `translate3d(0, ${s.lift.toFixed(2)}px, 0) rotateX(${s.rx.toFixed(3)}deg) rotateY(${s.ry.toFixed(3)}deg)`;
    }

    el.style.setProperty('--glow-x', `${s.glowX.toFixed(1)}%`);
    el.style.setProperty('--glow-y', `${s.glowY.toFixed(1)}%`);

    if (!settled) {
      rafRef.current = window.requestAnimationFrame(animateTilt);
    }
  }, []);

  const kickTiltLoop = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(animateTilt);
    }
  }, [animateTilt]);

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (!canTilt()) return;
      const el = cardRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      const s = stateRef.current;
      s.targetRy = (px - 0.5) * (tiltMax * 2);
      s.targetRx = (0.5 - py) * (tiltMax * 2);
      s.targetLift = -liftPx;
      s.targetGlowX = px * 100;
      s.targetGlowY = py * 100;

      kickTiltLoop();
    },
    [canTilt, tiltMax, liftPx, kickTiltLoop]
  );

  const handleMouseEnter = useCallback(() => {
    if (!canTilt()) return;
    setIsHovered(true);
    stateRef.current.targetLift = -liftPx;
    kickTiltLoop();
  }, [canTilt, liftPx, kickTiltLoop]);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    const s = stateRef.current;
    s.targetRx = 0;
    s.targetRy = 0;
    s.targetLift = 0;
    kickTiltLoop();
  }, [kickTiltLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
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
        {children}
      </Tag>
    </div>
  );
}

/* ============================================================================
   SpatialBackdrop: Whisper-subtle monochrome studio depth vignette (no purple
   or colored neon overlays) that shifts gently on scroll for quiet spatial depth
   ============================================================================ */

export function SpatialBackdrop() {
  const keyLightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotion()) return;

    let raf: number | null = null;
    const syncLight = () => {
      raf = null;
      const y = window.scrollY || 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, y / max);

      if (keyLightRef.current) {
        keyLightRef.current.style.transform = `translate3d(0, ${(-ratio * 90).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (raf !== null) return;
      raf = window.requestAnimationFrame(syncLight);
    };

    syncLight();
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
      {/* Pure neutral overhead studio luminance — zero color cast */}
      <div
        ref={keyLightRef}
        className="absolute -top-[28vh] left-1/2 -translate-x-1/2 w-[110vw] max-w-[1440px] h-[75vh] will-change-transform"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 25%, rgba(255, 255, 255, 0.032) 0%, rgba(255, 255, 255, 0.01) 42%, transparent 72%)',
        }}
      />
    </div>
  );
}
