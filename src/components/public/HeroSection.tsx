import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import type { CapabilityGroup, ContactConfig, HeroConfig } from '../../types/portfolio.ts';
import { getSafeHref } from '../../utils/themeStyle.ts';
import { KineticText } from './KineticText.tsx';
import { LottieVisual } from './LottieVisual.tsx';
import { SectionShell } from './SectionShell.tsx';
import { ParallaxLayer, SpatialCard } from './SpatialMotion.tsx';

interface HeroSectionProps {
  hero: HeroConfig;
  capabilities: CapabilityGroup[];
  contact: ContactConfig;
  onConnect: () => void;
}

function isJsonAssetUrl(url: string): boolean {
  const cleanPath = url.split('?')[0].split('#')[0].toLowerCase();
  return cleanPath.endsWith('.json');
}

export function HeroSection({
  hero,
  capabilities,
  contact,
  onConnect,
}: HeroSectionProps) {
  const [resumeOpen, setResumeOpen] = useState(false);
  const [heroVisualFailed, setHeroVisualFailed] = useState(false);

  const safeResumeHref = hero.resumeUrl ? getSafeHref(hero.resumeUrl) : '';
  const hasResumeLink = Boolean(safeResumeHref && safeResumeHref !== '#');
  const isPdfResume = safeResumeHref.split('?')[0].toLowerCase().endsWith('.pdf');

  const safeVisualHref = hero.customVisualUrl ? getSafeHref(hero.customVisualUrl) : '';
  const hasCustomVisual = Boolean(safeVisualHref && safeVisualHref !== '#');
  const isJsonVisual = hasCustomVisual && isJsonAssetUrl(safeVisualHref);

  useEffect(() => {
    setHeroVisualFailed(false);
  }, [safeVisualHref]);

  return (
    <SectionShell
      id="hero-start"
      background={hero.background}
      className="min-h-[92vh] flex items-center pt-28 pb-20 sm:pt-32 sm:pb-28 lg:pt-36 lg:pb-32 px-5 sm:px-10 lg:px-16 scroll-mt-16"
    >
      <div className="w-full max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-12 lg:gap-10">
        {/* Left column: Kicker, 2-line display name, bio, CTA pair */}
        <ParallaxLayer speed={-0.14} maxShift={26} desktopOnly className="lg:col-span-8 min-w-0">
          <p
            className="font-mono-kicker text-[11px] sm:text-[13px] uppercase mb-6 sm:mb-7"
            style={{ color: 'var(--accent)' }}
          >
            [ {hero.kicker} ]
          </p>

          <div className="mb-7 sm:mb-8 max-w-full">
            <KineticText
              as="h2"
              lines={[hero.nameLine1, hero.nameLine2]}
              styleConfig={hero.nameStyle}
              baseColor="var(--text-primary)"
              baseFontSize="clamp(2.25rem, 4.6vw, 4.1rem)"
              align="left"
              className="font-extrabold uppercase"
              imageMaxHeightClass="max-h-28 sm:max-h-36"
            />
          </div>

          <div className="max-w-[560px] mb-9 sm:mb-10">
            <KineticText
              as="p"
              lines={[hero.bio]}
              styleConfig={hero.bioStyle}
              baseColor="var(--text-secondary)"
              baseFontSize="clamp(0.95rem, 1.25vw, 1.1rem)"
              align="left"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3.5 sm:gap-4">
            {hasResumeLink ? (
              <a
                href={safeResumeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="portfolio-btn inline-flex items-center justify-center px-6 sm:px-7 py-3.5 rounded-sm text-xs font-semibold uppercase tracking-[0.16em] whitespace-nowrap cursor-pointer"
              >
                {hero.resumeButtonText}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setResumeOpen(true)}
                className="portfolio-btn px-6 sm:px-7 py-3.5 rounded-sm text-xs font-semibold uppercase tracking-[0.16em] whitespace-nowrap cursor-pointer"
              >
                {hero.resumeButtonText}
              </button>
            )}
            <button
              type="button"
              onClick={onConnect}
              className="portfolio-btn px-7 sm:px-8 py-3.5 rounded-sm text-xs font-semibold uppercase tracking-[0.16em] whitespace-nowrap cursor-pointer"
            >
              {hero.connectButtonText}
            </button>
          </div>
        </ParallaxLayer>

        {/* Right column: Luminous orbital halo ring, uploaded image, or Lottie JSON animation */}
        <ParallaxLayer speed={0.28} maxShift={48} scaleRange={0.025} desktopOnly className="lg:col-span-4 flex items-center justify-center">
          {hero.visualMode === 'image' && hasCustomVisual && !heroVisualFailed ? (
            isJsonVisual ? (
              <div className="w-full max-w-[340px] aspect-square flex items-center justify-center overflow-hidden">
                <LottieVisual
                  key={safeVisualHref}
                  url={safeVisualHref}
                  onError={() => setHeroVisualFailed(true)}
                />
              </div>
            ) : (
              <div className="w-full max-w-[340px] aspect-square">
                <SpatialCard
                  tiltMax={5}
                  liftPx={8}
                  className="w-full h-full rounded-xl border"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <img
                    src={safeVisualHref}
                    alt={`${hero.nameLine1} ${hero.nameLine2} featured artwork`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroVisualFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </SpatialCard>
              </div>
            )
          ) : (
            <div
              aria-hidden="true"
              className="relative w-[220px] h-[220px] sm:w-[290px] sm:h-[290px] lg:w-[320px] lg:h-[320px] flex items-center justify-center"
            >
              <div
                className="absolute inset-0 rounded-full blur-[52px] opacity-60 halo-orbit-ring"
                style={{
                  background:
                    'conic-gradient(from 210deg, var(--halo-start), var(--halo-mid), var(--halo-end), var(--halo-start))',
                }}
              />
              <div
                className="relative w-[178px] h-[178px] sm:w-[230px] sm:h-[230px] lg:w-[250px] lg:h-[250px] rounded-full p-[16px] sm:p-[20px] halo-orbit-ring"
                style={{
                  background:
                    'conic-gradient(from 200deg, var(--halo-start) 0deg, #F472B6 95deg, var(--halo-mid) 175deg, var(--halo-end) 255deg, var(--halo-start) 360deg)',
                  boxShadow: '0 0 60px rgba(139, 92, 246, 0.35)',
                }}
              >
                <div
                  className="w-full h-full rounded-full"
                  style={{
                    backgroundColor: 'var(--bg)',
                    boxShadow: 'inset 0 0 38px rgba(0, 0, 0, 0.92)',
                  }}
                />
              </div>
            </div>
          )}
        </ParallaxLayer>
      </div>

      {/* Resume Modal */}
      {resumeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resume Preview"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm"
          onClick={() => setResumeOpen(false)}
        >
          <div
            className="floating-surface w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-lg border p-5 sm:p-8"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-start justify-between gap-4 pb-5 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="min-w-0">
                <p
                  className="font-mono-kicker text-xs uppercase mb-2"
                  style={{ color: 'var(--accent)' }}
                >
                  CURRICULUM VITAE
                </p>
                <h3 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {contact.vcard.fullName}
                </h3>
                <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                  {contact.vcard.title} · {contact.vcard.organization} · {contact.vcard.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResumeOpen(false)}
                aria-label="Close resume preview"
                className="p-2 rounded-md border hover:opacity-80 cursor-pointer shrink-0"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {safeResumeHref && isPdfResume ? (
              <div className="mt-6 space-y-4">
                <iframe
                  src={safeResumeHref}
                  title="Resume PDF"
                  className="w-full h-[55vh] rounded border bg-white"
                  style={{ borderColor: 'var(--border)' }}
                />
                <div className="flex justify-end gap-3">
                  <a
                    href={safeResumeHref}
                    download
                    className="portfolio-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-sm text-xs font-semibold uppercase tracking-wider"
                  >
                    <Download className="w-4 h-4" />
                    Download PDF
                  </a>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-6">
                {safeResumeHref && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 p-4 rounded border"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="w-5 h-5" style={{ color: 'var(--accent)' }} />
                      <span className="text-sm font-medium">External Resume File</span>
                    </div>
                    <a
                      href={safeResumeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="portfolio-btn inline-flex items-center gap-2 px-4 py-2 rounded-sm text-xs font-semibold uppercase tracking-wider"
                    >
                      Open File
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <div>
                  <h4
                    className="text-xs font-mono-kicker uppercase mb-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    PROFILE SUMMARY
                  </h4>
                  <p
                    className="text-sm sm:text-base leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {hero.resumeSummary}
                  </p>
                </div>

                <div>
                  <h4
                    className="text-xs font-mono-kicker uppercase mb-3"
                    style={{ color: 'var(--accent)' }}
                  >
                    CORE DISCIPLINES
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {capabilities.slice(0, 4).map((group) => (
                      <div
                        key={group.id}
                        className="p-4 rounded border"
                        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
                      >
                        <p
                          className="text-xs font-mono-kicker uppercase mb-2"
                          style={{ color: 'var(--accent)' }}
                        >
                          {group.title}
                        </p>
                        <p
                          className="text-sm leading-relaxed"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {group.items.join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {contact.vcard.email} · {contact.vcard.city}, {contact.vcard.country}
                  </p>
                  <a
                    href="/api/vcard"
                    download
                    className="portfolio-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-sm text-xs font-semibold uppercase tracking-wider"
                  >
                    <Download className="w-4 h-4" />
                    Save Contact Card (VCF)
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </SectionShell>
  );
}
