import { useEffect, useRef, useState } from 'react';
import lottie, { type AnimationItem } from 'lottie-web';

interface LottieVisualProps {
  url: string;
  className?: string;
  onError?: () => void;
}

export function LottieVisual({ url, className = '', onError }: LottieVisualProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let animation: AnimationItem | null = null;
    const controller = new AbortController();

    async function load() {
      setFailed(false);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('Failed to load animation JSON');
        const json = (await res.json()) as Record<string, unknown>;
        if (!active || !containerRef.current) return;

        // Validate basic Lottie structure before handing off to lottie-web
        if (!json || typeof json !== 'object' || !Array.isArray(json.layers)) {
          throw new Error('Invalid Lottie JSON structure');
        }

        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        animation = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: !prefersReduced,
          autoplay: !prefersReduced,
          animationData: json,
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid meet',
          },
        });
      } catch (err) {
        if (controller.signal.aborted || !active) return;
        setFailed(true);
        if (onError) onError();
        void err;
      }
    }

    load();

    return () => {
      active = false;
      controller.abort();
      if (animation) {
        animation.destroy();
      }
    };
  }, [url, onError]);

  if (failed) return null;

  return (
    <div
      ref={containerRef}
      aria-label="Animated Hero Visual"
      className={`w-full h-full flex items-center justify-center ${className}`}
    />
  );
}
