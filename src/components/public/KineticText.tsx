import { useState, type CSSProperties } from 'react';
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

  const Tag = as;

  // Mode 1: Replace text with an uploaded custom wordmark/graphic image
  if (
    styleConfig.textMode === 'image_replace' &&
    styleConfig.imageUrl &&
    !imgFailed
  ) {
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

  const isImageFill =
    styleConfig.textMode === 'image_fill' && Boolean(styleConfig.imageUrl);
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
  const shouldRunBouncy =
    interactive && (styleConfig.hoverEffect !== 'none' || styleConfig.idleWave);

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

  const waveClass = styleConfig.idleWave
    ? styleConfig.waveIntensity === 'vivid'
      ? 'bouncy-wave-vivid'
      : styleConfig.waveIntensity === 'subtle'
        ? 'bouncy-wave-subtle'
        : 'bouncy-wave-medium'
    : '';

  const bouncyStyle: CSSProperties = {
    fontFamily: fontStack,
    letterSpacing: `${styleConfig.letterSpacing ?? 0}em`,
    lineHeight: styleConfig.lineHeight || 1.05,
    '--kinetic-base-color': baseColor,
    '--kinetic-wave-color': styleConfig.hoverColor || '#7B5CF0',
    '--bouncy-scale': scale,
    '--bouncy-desktop-size': baseFontSize || '45px',
    '--bouncy-mobile-size': mobileFontSize || '32px',
  } as CSSProperties;

  return (
    <Tag
      className={`bouncy-container ${alignClass} ${hoverClass} ${waveClass} ${className}`}
      style={bouncyStyle}
    >
      {lines.map((line, lineIdx) => {
        const chars = Array.from(line);
        let letterIndex = 0;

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

              const delaySec = (letterIndex * 0.1).toFixed(1);
              letterIndex += 1;

              return (
                <span
                  key={`${lineIdx}-${charIdx}`}
                  data-cursor="letter"
                  className="bouncy-letter"
                  style={
                    {
                      '--bouncy-delay': styleConfig.idleWave ? `${delaySec}s` : '0s',
                      animationDelay: styleConfig.idleWave ? `${delaySec}s` : undefined,
                      ...imageFillStyles,
                    } as CSSProperties
                  }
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
