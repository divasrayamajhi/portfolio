import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TextStyleConfig } from '../../types/portfolio.ts';
import { getFontStack, getSafeHref } from '../../utils/themeStyle.ts';

interface KineticTextProps {
  lines: string[];
  styleConfig: TextStyleConfig;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  className?: string;
  baseColor?: string;
  baseFontSize?: string;
  mobileFontSize?: string;
  imageMaxHeightClass?: string;
  align?: 'left' | 'center' | 'right';
  /** Only enabled for the main name text; all other site copy remains cleanly static. */
  interactive?: boolean;
}

export function KineticText({
  lines,
  styleConfig,
  as = 'h2',
  className = '',
  baseColor = 'var(--text-primary)',
  baseFontSize,
  mobileFontSize,
  imageMaxHeightClass = 'max-h-24 sm:max-h-32',
  align = 'left',
  interactive = false,
}: KineticTextProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const containerRef = useRef<HTMLElement | null>(null);
  const animationsRef = useRef<Animation[]>([]);
  const mouseHoveredRef = useRef(false);

  const Tag = as;

  const isImageReplace =
    styleConfig.textMode === 'image_replace' &&
    Boolean(styleConfig.imageUrl) &&
    !imgFailed;

  const shouldRunBouncy =
    !isImageReplace &&
    interactive &&
    (styleConfig.hoverEffect !== 'none' || styleConfig.idleWave);

  const isImageFill =
    styleConfig.textMode === 'image_fill' && Boolean(styleConfig.imageUrl);

  const stopWaveAnimations = useCallback(() => {
    for (const anim of animationsRef.current) {
      try {
        anim.cancel();
      } catch {
        // Ignore already finished animations
      }
    }
    animationsRef.current = [];
  }, []);

  const startWaveAnimations = useCallback(() => {
    stopWaveAnimations();
    const container = containerRef.current;
    if (!container || !shouldRunBouncy || !styleConfig.idleWave || mouseHoveredRef.current) {
      return;
    }

    const liftPx =
      styleConfig.waveIntensity === 'vivid'
        ? -13
        : styleConfig.waveIntensity === 'subtle'
          ? -5
          : -8;

    const computedBaseColor = getComputedStyle(container).color || '#ffffff';
    const waveColor = styleConfig.hoverColor || '#7B5CF0';
    const lineNodes = container.querySelectorAll<HTMLElement>('.name-line');
    const created: Animation[] = [];

    lineNodes.forEach((lineEl) => {
      const letterNodes = lineEl.querySelectorAll<HTMLElement>('.bouncy-letter');
      letterNodes.forEach((letterEl, idx) => {
        if (typeof letterEl.animate !== 'function') return;
        const keyframes: Keyframe[] = isImageFill
          ? [
              { transform: 'translate3d(0, 0px, 0)', offset: 0 },
              { transform: `translate3d(0, ${liftPx}px, 0)`, offset: 0.075 },
              { transform: 'translate3d(0, 0px, 0)', offset: 0.15 },
              { transform: 'translate3d(0, 0px, 0)', offset: 1 },
            ]
          : [
              { transform: 'translate3d(0, 0px, 0)', color: computedBaseColor, offset: 0 },
              { transform: `translate3d(0, ${liftPx}px, 0)`, color: waveColor, offset: 0.075 },
              { transform: 'translate3d(0, 0px, 0)', color: computedBaseColor, offset: 0.15 },
              { transform: 'translate3d(0, 0px, 0)', color: computedBaseColor, offset: 1 },
            ];

        try {
          const anim = letterEl.animate(keyframes, {
            duration: 5000,
            delay: idx * 100,
            iterations: Infinity,
            easing: 'ease-in-out',
          });
          created.push(anim);
        } catch {
          // Ignore browsers where Web Animations keyframes fail
        }
      });
    });

    animationsRef.current = created;
  }, [
    isImageFill,
    shouldRunBouncy,
    stopWaveAnimations,
    styleConfig.hoverColor,
    styleConfig.idleWave,
    styleConfig.waveIntensity,
  ]);

  const linesKey = lines.join('\n');

  useEffect(() => {
    if (!shouldRunBouncy || !styleConfig.idleWave) {
      stopWaveAnimations();
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      startWaveAnimations();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      stopWaveAnimations();
    };
  }, [shouldRunBouncy, styleConfig.idleWave, linesKey, baseColor, startWaveAnimations, stopWaveAnimations]);

  // Mode 1: Replace text with an uploaded custom wordmark/graphic image
  if (isImageReplace) {
    const justify =
      align === 'center'
        ? 'justify-center'
        : align === 'right'
          ? 'justify-end'
          : 'justify-start';
    return (
      <div className={`flex ${justify} w-full`}>
        <img
          src={getSafeHref(styleConfig.imageUrl)}
          alt={lines.join(' ')}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-auto object-contain ${imageMaxHeightClass}`}
          style={{
            transform: `scale(${styleConfig.fontSizeScale || 1})`,
            transformOrigin:
              align === 'center' ? 'center' : align === 'right' ? 'right' : 'left',
          }}
        />
      </div>
    );
  }

  const fontStack = getFontStack(styleConfig.fontFamily);
  const scale = styleConfig.fontSizeScale || 1;
  const computedFontSize = baseFontSize
    ? `calc(${baseFontSize} * ${scale})`
    : scale !== 1
      ? `${scale}em`
      : undefined;

  const safeFillUrl = isImageFill ? getSafeHref(styleConfig.imageUrl) : '';

  const imageFillStyles: CSSProperties =
    isImageFill && safeFillUrl !== '#'
      ? {
          backgroundImage: `url("${safeFillUrl}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }
      : {};

  // Non-interactive mode (default for all site headings, labels, and body copy)
  if (!shouldRunBouncy) {
    const staticStyle: CSSProperties = {
      fontFamily: fontStack,
      letterSpacing: `${styleConfig.letterSpacing ?? 0}em`,
      wordSpacing: `${styleConfig.wordSpacing ?? 0}em`,
      lineHeight: styleConfig.lineHeight || 1.05,
      fontSize: computedFontSize,
      color: baseColor,
      textAlign: align,
      ...imageFillStyles,
    };

    return (
      <Tag className={className} style={staticStyle}>
        {lines.map((line, idx) => (
          <span key={idx} className="block">
            {line}
          </span>
        ))}
      </Tag>
    );
  }

  // Interactive Bouncy Name mode (matches the exact .bouncy-container / .name-line / span CSS pattern)
  const alignClass =
    align === 'left'
      ? 'bouncy-align-left'
      : align === 'right'
        ? 'bouncy-align-right'
        : '';

  const hoverClass =
    styleConfig.hoverEffect === 'pop_color'
      ? 'bouncy-hover-pop'
      : styleConfig.hoverEffect === 'lift_tilt'
        ? 'bouncy-hover-tilt'
        : styleConfig.hoverEffect === 'magnetic_stretch'
          ? 'bouncy-hover-stretch'
          : '';

  const bouncyStyle: CSSProperties = {
    fontFamily: fontStack,
    letterSpacing: `${styleConfig.letterSpacing ?? 0}em`,
    lineHeight: styleConfig.lineHeight || 1.05,
    color: baseColor,
    '--kinetic-base-color': baseColor,
    '--kinetic-wave-color': styleConfig.hoverColor || '#7B5CF0',
    '--bouncy-scale': scale,
    '--bouncy-desktop-size': baseFontSize || '45px',
    '--bouncy-mobile-size': mobileFontSize || '32px',
  } as CSSProperties;

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        containerRef.current = node;
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') {
          mouseHoveredRef.current = true;
          stopWaveAnimations();
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          mouseHoveredRef.current = false;
          startWaveAnimations();
        }
      }}
      className={`bouncy-container ${alignClass} ${hoverClass} ${className}`}
      style={bouncyStyle}
    >
      {lines.map((line, lineIdx) => {
        const chars = Array.from(line);

        return (
          <span key={lineIdx} className="name-line">
            {chars.map((char, charIdx) => {
              if (char === ' ') {
                return (
                  <span
                    key={`${lineIdx}-${charIdx}`}
                    aria-hidden="true"
                    className="inline-block"
                    style={{ width: `${0.32 + (styleConfig.wordSpacing || 0)}em` }}
                  >
                    &nbsp;
                  </span>
                );
              }

              return (
                <span
                  key={`${lineIdx}-${charIdx}`}
                  data-cursor="letter"
                  className="bouncy-letter"
                  style={imageFillStyles}
                >
                  {char}
                </span>
              );
            })}
          </span>
        );
      })}
    </Tag>
  );
}
