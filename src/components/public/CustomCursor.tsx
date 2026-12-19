import { useEffect, useRef, useState } from 'react';
import type { CursorConfig } from '../../types/portfolio.ts';

interface CustomCursorProps {
  config: CursorConfig;
}

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], input, textarea, select, [data-cursor="interactive"], [data-cursor="letter"]';

export function CustomCursor({ config }: CustomCursorProps) {
  const [finePointer, setFinePointer] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hoverMode, setHoverMode] = useState<'default' | 'interactive' | 'letter'>('default');
  const [pressed, setPressed] = useState(false);

  const outerRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const trailRefs = useRef<(HTMLDivElement | null)[]>([]);

  const targetPos = useRef({ x: -200, y: -200 });
  const ringPos = useRef({ x: -200, y: -200 });
  const trailPos = useRef(
    Array.from({ length: 5 }, () => ({ x: -200, y: -200 }))
  );

  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    setFinePointer(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setFinePointer(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Toggle native cursor visibility on document body cleanly
  useEffect(() => {
    if (config.enabled && config.hideNativeCursor && finePointer) {
      document.body.classList.add('custom-cursor-hidden');
    } else {
      document.body.classList.remove('custom-cursor-hidden');
    }
    return () => {
      document.body.classList.remove('custom-cursor-hidden');
    };
  }, [config.enabled, config.hideNativeCursor, finePointer]);

  useEffect(() => {
    if (!config.enabled || !finePointer) return;

    const handleMove = (e: PointerEvent) => {
      targetPos.current.x = e.clientX;
      targetPos.current.y = e.clientY;
      setVisible(true);

      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el?.closest('[data-cursor="letter"]')) {
        setHoverMode('letter');
      } else if (el?.closest(INTERACTIVE_SELECTOR)) {
        setHoverMode('interactive');
      } else {
        setHoverMode('default');
      }
    };

    const handleLeave = () => setVisible(false);
    const handleDown = () => setPressed(true);
    const handleUp = () => setPressed(false);

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave);
    window.addEventListener('pointerdown', handleDown);
    window.addEventListener('pointerup', handleUp);

    let rafId = 0;
    const ease = Math.min(0.5, Math.max(0.06, config.smoothness || 0.18));

    const tick = () => {
      ringPos.current.x += (targetPos.current.x - ringPos.current.x) * ease;
      ringPos.current.y += (targetPos.current.y - ringPos.current.y) * ease;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetPos.current.x}px, ${targetPos.current.y}px, 0)`;
      }
      if (outerRef.current) {
        outerRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0)`;
      }

      if (config.style === 'magnetic_trail') {
        for (let i = 0; i < trailPos.current.length; i++) {
          const leader = i === 0 ? targetPos.current : trailPos.current[i - 1];
          const follower = trailPos.current[i];
          follower.x += (leader.x - follower.x) * Math.max(0.12, ease + 0.1);
          follower.y += (leader.y - follower.y) * Math.max(0.12, ease + 0.1);
          const node = trailRefs.current[i];
          if (node) {
            node.style.transform = `translate3d(${follower.x}px, ${follower.y}px, 0)`;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
      window.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [config.enabled, config.smoothness, config.style, finePointer]);

  if (!config.enabled || !finePointer) return null;

  const isHover = hoverMode !== 'default';
  const baseScale = pressed
    ? 0.82
    : hoverMode === 'letter'
      ? Math.max(1.25, config.hoverScale)
      : isHover
        ? config.hoverScale
        : 1;

  const size = config.size || 38;
  const dotSize = config.dotSize || 8;
  const color = config.color || '#7B61FF';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 180ms ease' }}
    >
      {/* Magnetic Trail Dots */}
      {config.style === 'magnetic_trail' &&
        trailPos.current.map((_, idx) => {
          const segSize = Math.max(4, dotSize + (4 - idx) * 2.5);
          const segOpacity = 0.65 - idx * 0.11;
          return (
            <div
              key={idx}
              ref={(el) => {
                trailRefs.current[idx] = el;
              }}
              className="fixed top-0 left-0 will-change-transform"
              style={{
                marginLeft: -segSize / 2,
                marginTop: -segSize / 2,
              }}
            >
              <div
                className="rounded-full"
                style={{
                  width: segSize,
                  height: segSize,
                  backgroundColor: color,
                  opacity: segOpacity,
                }}
              />
            </div>
          );
        })}

      {/* Outer Ring / Spotlight / Diamond / Crosshair / Invert Disc */}
      {config.style !== 'solid_circle' && config.style !== 'magnetic_trail' && (
        <div
          ref={outerRef}
          className={`fixed top-0 left-0 will-change-transform ${
            config.style === 'invert_blend' ? 'mix-blend-difference' : ''
          }`}
          style={{
            marginLeft: -size / 2,
            marginTop: -size / 2,
          }}
        >
          {config.style === 'spotlight' ? (
            <div
              className="rounded-full transition-transform duration-200 ease-out"
              style={{
                width: size * 2.6,
                height: size * 2.6,
                marginLeft: -(size * 0.8),
                marginTop: -(size * 0.8),
                transform: `scale(${baseScale})`,
                background: `radial-gradient(circle, ${color}55 0%, ${color}18 42%, transparent 72%)`,
              }}
            />
          ) : config.style === 'invert_blend' ? (
            <div
              className="rounded-full bg-white transition-transform duration-200 ease-out"
              style={{
                width: size,
                height: size,
                transform: `scale(${baseScale})`,
              }}
            />
          ) : config.style === 'diamond' ? (
            <div
              className="transition-transform duration-200 ease-out"
              style={{
                width: size,
                height: size,
                border: `1.75px solid ${color}`,
                transform: `rotate(45deg) scale(${baseScale})`,
                backgroundColor: isHover ? `${color}1A` : 'transparent',
              }}
            />
          ) : config.style === 'crosshair' ? (
            <div
              className="relative flex items-center justify-center rounded-full transition-transform duration-200 ease-out"
              style={{
                width: size,
                height: size,
                border: `1.25px solid ${color}99`,
                transform: `scale(${baseScale})`,
              }}
            >
              <span
                className="absolute w-3.5 h-[1.5px]"
                style={{ backgroundColor: color }}
              />
              <span
                className="absolute h-3.5 w-[1.5px]"
                style={{ backgroundColor: color }}
              />
            </div>
          ) : (
            /* ring_dot and hollow_ring */
            <div
              className="rounded-full transition-transform duration-200 ease-out"
              style={{
                width: size,
                height: size,
                border: `1.75px solid ${color}`,
                backgroundColor:
                  hoverMode === 'letter'
                    ? `${color}22`
                    : isHover
                      ? `${color}14`
                      : 'transparent',
                transform: `scale(${baseScale})`,
                boxShadow: isHover ? `0 0 22px ${color}40` : 'none',
              }}
            />
          )}
        </div>
      )}

      {/* Center Precise Pointer Dot */}
      {config.style !== 'hollow_ring' &&
        config.style !== 'invert_blend' &&
        config.style !== 'crosshair' && (
          <div
            ref={dotRef}
            className="fixed top-0 left-0 will-change-transform"
            style={{
              marginLeft: -dotSize / 2,
              marginTop: -dotSize / 2,
            }}
          >
            <div
              className="rounded-full transition-transform duration-150 ease-out"
              style={{
                width: dotSize,
                height: dotSize,
                backgroundColor: color,
                transform:
                  config.style === 'solid_circle'
                    ? `scale(${baseScale * 1.4})`
                    : pressed
                      ? 'scale(1.35)'
                      : 'scale(1)',
                boxShadow: `0 0 10px ${color}80`,
              }}
            />
          </div>
        )}
    </div>
  );
}
