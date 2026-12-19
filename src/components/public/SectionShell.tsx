import type { ReactNode } from 'react';
import type { BackgroundConfig } from '../../types/portfolio.ts';
import { buildBackgroundLayer } from '../../utils/themeStyle.ts';

interface SectionShellProps {
  id?: string;
  ariaLabel?: string;
  background?: BackgroundConfig;
  fallbackColor?: string;
  className?: string;
  children: ReactNode;
}

export function SectionShell({
  id,
  ariaLabel,
  background,
  fallbackColor = '#070709',
  className = '',
  children,
}: SectionShellProps) {
  const { containerStyle, hasOverlay, overlayStyle } = buildBackgroundLayer(
    background,
    fallbackColor
  );

  return (
    <section
      id={id}
      aria-label={ariaLabel}
      className={`relative overflow-x-clip ${className}`}
      style={containerStyle}
    >
      {hasOverlay && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={overlayStyle}
        />
      )}
      <div className="relative z-10 w-full">{children}</div>
    </section>
  );
}
