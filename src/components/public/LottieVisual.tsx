import { useEffect, useRef, useState } from 'react';
import lottie, { type AnimationItem } from 'lottie-web/build/player/lottie_light';

interface LottieVisualProps {
  url: string;
  className?: string;
  onError?: () => void;
}

export function LottieVisual({ url, className = '', onError }: LottieVisualProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onErrorRef = useRef(onError);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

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

        if (!json || typeof json !== 'object' || Array.isArray(json)) {
          throw new Error('Invalid JSON animation file');
        }

        containerRef.current.innerHTML = '';
        animation = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: json,
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid meet',
          },
        });

        animation.addEventListener('data_failed', () => {
          if (!active) return;
          setFailed(true);
          onErrorRef.current?.();
        });
      } catch (err) {
        if (controller.signal.aborted || !active) return;
        setFailed(true);
        onErrorRef.current?.();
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
  }, [url]);

  if (failed) return null;

  return (
    <div
      ref={containerRef}
      aria-label="Animated Hero Visual"
      className={`block w-full h-full [&>svg]:w-full [&>svg]:h-full [&>svg]:max-w-full [&>svg]:max-h-full ${className}`}
    />
  );
}
