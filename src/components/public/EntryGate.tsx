import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import type { EntryGateConfig } from '../../types/portfolio.ts';
import { KineticText } from './KineticText.tsx';
import { SectionShell } from './SectionShell.tsx';

interface EntryGateProps {
  config: EntryGateConfig;
  isExiting: boolean;
  siteBgStyle?: CSSProperties;
  siteOverlayStyle?: CSSProperties;
  hasSiteOverlay?: boolean;
  onEnter: () => void;
  onOpenAdmin: () => void;
}

export function EntryGate({
  config,
  isExiting,
  siteBgStyle,
  siteOverlayStyle,
  hasSiteOverlay = false,
  onEnter,
  onOpenAdmin,
}: EntryGateProps) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  // Allow pressing Enter key while on the entry screen
  useEffect(() => {
    if (isExiting || !config.enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
        onEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExiting, config.enabled, onEnter]);

  if (!config.enabled) return null;

  const inheritSiteBg = config.background.mode === 'inherit';
  const duration = reducedMotion ? '0ms' : '740ms';
  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden ${
        isExiting ? 'pointer-events-none' : ''
      }`}
      style={{
        backgroundColor: 'var(--bg)',
        ...(inheritSiteBg ? siteBgStyle : undefined),
        transform: isExiting ? 'translate3d(0, -100%, 0)' : undefined,
        opacity: isExiting ? 0.92 : 1,
        transition: `transform ${duration} ${easing}, opacity ${duration} ease`,
        willChange: isExiting ? 'transform, opacity' : undefined,
      }}
    >
      {inheritSiteBg && hasSiteOverlay && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={siteOverlayStyle}
        />
      )}

      <SectionShell
        ariaLabel="Portfolio Introduction"
        background={config.background}
        className="h-[100dvh] w-full flex flex-col items-center justify-center px-5 sm:px-10 lg:px-16 py-16 overflow-hidden"
      >
        <div
          className="relative z-10 w-full max-w-[1340px] mx-auto flex flex-col items-center justify-center"
          style={{
            opacity: isExiting ? 0 : 1,
            transition: `opacity ${reducedMotion ? '0ms' : '420ms'} ease`,
          }}
        >
          {/* Responsive 3-zone lockup: Left Text on top in mobile/tablet (<1280px), Left-Center-Right on desktop */}
          <div className="w-full grid grid-cols-1 xl:grid-cols-[minmax(160px,1fr)_auto_minmax(160px,1fr)] items-center gap-4 sm:gap-6 xl:gap-12">
            {/* Left side: Visual Designer (top on mobile & tablet, left on desktop) */}
            <div
              className="flex justify-center xl:justify-end order-1 min-w-0"
              style={{
                transform: isExiting ? 'translate3d(-55px, -36px, 0)' : undefined,
                transition: `transform ${duration} ${easing}`,
                willChange: isExiting ? 'transform' : undefined,
              }}
            >
              <KineticText
                as="p"
                lines={[config.leftRoleText]}
                styleConfig={config.sideTextStyle}
                baseColor="var(--accent)"
                baseFontSize="clamp(0.85rem, 1.1vw, 0.98rem)"
                align="center"
                className="font-medium xl:text-right break-words"
                imageMaxHeightClass="max-h-10"
              />
            </div>

            {/* Center: DIVAS / RAYAMAJHI — the ONLY interactive text on the entire site */}
            <div
              className="text-center order-2 py-2 sm:py-4 xl:py-8 px-2 sm:px-4 min-w-0 max-w-full"
              style={{
                transform: isExiting
                  ? 'translate3d(0, -85px, 0) scale(0.94)'
                  : undefined,
                transition: `transform ${duration} ${easing}`,
                willChange: isExiting ? 'transform' : undefined,
              }}
            >
              <KineticText
                as="h1"
                interactive
                lines={[config.nameLine1, config.nameLine2]}
                styleConfig={config.nameStyle}
                baseColor="var(--text-primary)"
                baseFontSize="45px"
                mobileFontSize="32px"
                align="center"
                imageMaxHeightClass="max-h-28 sm:max-h-40"
              />
            </div>

            {/* Right side: Based in Bharatpur Chitwan (bottom on mobile & tablet, right on desktop) */}
            <div
              className="flex justify-center xl:justify-start order-3 min-w-0"
              style={{
                transform: isExiting ? 'translate3d(55px, -36px, 0)' : undefined,
                transition: `transform ${duration} ${easing}`,
                willChange: isExiting ? 'transform' : undefined,
              }}
            >
              <KineticText
                as="p"
                lines={[config.rightLocationText]}
                styleConfig={config.sideTextStyle}
                baseColor="var(--accent)"
                baseFontSize="clamp(0.85rem, 1.1vw, 0.98rem)"
                align="center"
                className="font-medium xl:text-left break-words"
                imageMaxHeightClass="max-h-10"
              />
            </div>
          </div>

          {/* ENTER CTA button */}
          <div
            className="mt-10 sm:mt-14"
            style={{
              transform: isExiting ? 'translate3d(0, 28px, 0)' : 'translate3d(0, 0, 0)',
              transition: `transform ${duration} ${easing}`,
              willChange: 'transform',
            }}
          >
            <button
              type="button"
              onClick={onEnter}
              disabled={isExiting}
              data-cursor="interactive"
              className="portfolio-btn group inline-flex items-center gap-3 px-8 sm:px-10 py-3.5 sm:py-4 rounded-sm text-xs sm:text-[13px] font-semibold tracking-[0.2em] uppercase cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4"
              style={{
                outlineColor: 'var(--accent)',
                boxShadow: '0 10px 32px -10px rgba(123, 97, 255, 0.5)',
              }}
            >
              <span>{config.enterButtonText}</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Subtle admin access shortcut while on the entry screen */}
        {!isExiting && (
          <button
            type="button"
            onClick={onOpenAdmin}
            data-cursor="interactive"
            aria-label="Open Admin Panel"
            className="fixed bottom-5 right-5 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border text-[11px] font-medium opacity-55 hover:opacity-100 transition-opacity cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'color-mix(in srgb, var(--surface) 82%, transparent)',
              color: 'var(--text-secondary)',
            }}
          >
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>Admin</span>
          </button>
        )}
      </SectionShell>
    </div>
  );
}
