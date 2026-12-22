import { useState } from 'react';
import { ChevronUp, Lock, MessageCircle, Phone } from 'lucide-react';
import type {
  BrandsConfig,
  ContactConfig,
  TestimonialsConfig,
} from '../../types/portfolio.ts';
import { getSafeHref } from '../../utils/themeStyle.ts';
import { smoothScrollToY } from '../../utils/smoothParallax.ts';
import { KineticText } from './KineticText.tsx';
import { SectionShell } from './SectionShell.tsx';
import { ParallaxLayer, SpatialCard } from './SpatialMotion.tsx';

interface BrandsAndContactSectionProps {
  brands: BrandsConfig;
  testimonials: TestimonialsConfig;
  contact: ContactConfig;
  onOpenAdmin: () => void;
}

function BrandLogoTile({
  name,
  logoUrl,
  displayText,
  accentColor,
}: {
  name: string;
  logoUrl: string;
  displayText: string;
  accentColor: string;
}) {
  const [failed, setFailed] = useState(false);

  if (logoUrl && !failed) {
    return (
      <div className="spatial-brand-tile flex items-center justify-center h-16 px-3">
        <img
          src={getSafeHref(logoUrl)}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-h-10 max-w-[130px] object-contain opacity-90 hover:opacity-100 transition-opacity"
        />
      </div>
    );
  }

  return (
    <div className="spatial-brand-tile flex items-center justify-center h-16 px-3">
      <span
        className="font-wordmark text-sm sm:text-base lg:text-lg font-bold uppercase tracking-[0.1em] select-none opacity-90 hover:opacity-100 transition-opacity text-center break-words"
        style={{ color: accentColor || 'var(--text-primary)' }}
      >
        {displayText || name}
      </span>
    </div>
  );
}

function TestimonialAvatar({ name, avatarUrl }: { name: string; avatarUrl: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  if (avatarUrl && !failed) {
    return (
      <img
        src={getSafeHref(avatarUrl)}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-11 h-11 rounded-full object-cover grayscale border shrink-0"
        style={{ borderColor: 'var(--border)' }}
      />
    );
  }

  return (
    <div
      className="w-11 h-11 rounded-full border flex items-center justify-center text-xs font-bold shrink-0"
      style={{
        borderColor: 'var(--border)',
        backgroundColor: 'var(--bg)',
        color: 'var(--text-primary)',
      }}
    >
      {initials || 'DR'}
    </div>
  );
}

export function BrandsAndContactSection({
  brands,
  testimonials,
  contact,
  onOpenAdmin,
}: BrandsAndContactSectionProps) {
  const scrollToTop = () => {
    smoothScrollToY(0);
  };

  return (
    <>
      {/* BRANDS I'VE WORKED WITH */}
      <SectionShell
        id="brands"
        background={brands.background}
        className="py-20 sm:py-28 lg:py-32 px-5 sm:px-10 lg:px-16 scroll-mt-16"
      >
        <div className="w-full max-w-[1240px] mx-auto">
          <ParallaxLayer speed={-0.1} maxShift={18} desktopOnly>
            <p
              className="font-mono-kicker text-xs uppercase mb-5"
              style={{ color: 'var(--accent)' }}
            >
              {brands.kicker}
            </p>

            <div className="mb-12 sm:mb-14">
              <KineticText
                as="h2"
                lines={[brands.headingLine1, brands.headingLine2]}
                styleConfig={brands.headingStyle}
                baseColor="var(--text-primary)"
                baseFontSize="clamp(2.5rem, 5.2vw, 4.9rem)"
                align="left"
                className="uppercase"
                imageMaxHeightClass="max-h-24 sm:max-h-32"
              />
            </div>
          </ParallaxLayer>

          <ParallaxLayer speed={0.14} maxShift={24} desktopOnly>
            <SpatialCard
              tiltMax={2.2}
              liftPx={6}
              className="portfolio-surface border rounded-md p-5 sm:p-10"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-6 sm:gap-y-8 gap-x-4 sm:gap-x-6 items-center">
                {brands.items.map((brand) => (
                  <BrandLogoTile
                    key={brand.id}
                    name={brand.name}
                    logoUrl={brand.logoUrl}
                    displayText={brand.displayText}
                    accentColor={brand.accentColor}
                  />
                ))}
              </div>
            </SpatialCard>
          </ParallaxLayer>
        </div>
      </SectionShell>

      {/* KIND WORDS */}
      <SectionShell
        id="testimonials"
        background={testimonials.background}
        className="py-20 sm:py-28 lg:py-32 px-5 sm:px-10 lg:px-16 scroll-mt-16"
      >
        <div className="w-full max-w-[1240px] mx-auto">
          <ParallaxLayer speed={-0.1} maxShift={18} desktopOnly>
            <p
              className="font-mono-kicker text-xs uppercase mb-5"
              style={{ color: 'var(--accent)' }}
            >
              {testimonials.kicker}
            </p>

            <div className="mb-12 sm:mb-14">
              <KineticText
                as="h2"
                lines={[testimonials.headingLine1, testimonials.headingLine2]}
                styleConfig={testimonials.headingStyle}
                baseColor="var(--text-primary)"
                baseFontSize="clamp(2.75rem, 5.5vw, 5.1rem)"
                align="left"
                className="uppercase"
                imageMaxHeightClass="max-h-24 sm:max-h-32"
              />
            </div>
          </ParallaxLayer>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {testimonials.items.map((item, idx) => (
              <ParallaxLayer
                key={item.id}
                speed={idx % 2 === 0 ? 0.08 : 0.2}
                maxShift={24}
                desktopOnly
                className="h-full"
              >
                <SpatialCard
                  as="blockquote"
                  tiltMax={3.6}
                  liftPx={7}
                  className="portfolio-surface border rounded-md p-6 sm:p-8 flex flex-col justify-between gap-5"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-3.5">
                    <TestimonialAvatar name={item.name} avatarUrl={item.avatarUrl} />
                    <div className="min-w-0">
                      <p
                        className="text-sm font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.name}
                      </p>
                      <p
                        className="text-xs mt-0.5 truncate"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.company}
                      </p>
                    </div>
                  </div>

                  <p
                    className="text-sm sm:text-[15px] italic leading-[1.75]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    “{item.quote}”
                  </p>
                </SpatialCard>
              </ParallaxLayer>
            ))}
          </div>
        </div>
      </SectionShell>

      {/* SAY HELLO! */}
      <SectionShell
        id="contact"
        background={contact.background}
        className="py-24 sm:py-32 lg:py-36 px-5 sm:px-10 lg:px-16 scroll-mt-16"
      >
        <ParallaxLayer speed={-0.12} maxShift={24} desktopOnly className="w-full max-w-[680px] mx-auto text-center">
          <p
            className="font-mono-kicker text-xs uppercase mb-5"
            style={{ color: 'var(--accent)' }}
          >
            {contact.kicker}
          </p>

          <div className="mb-7">
            <KineticText
              as="h2"
              lines={[contact.headingLine1, contact.headingLine2]}
              styleConfig={contact.headingStyle}
              baseColor="var(--text-primary)"
              baseFontSize="clamp(3rem, 6.5vw, 5.6rem)"
              align="center"
              className="uppercase"
              imageMaxHeightClass="max-h-24 sm:max-h-36"
            />
          </div>

          <p
            className="text-sm sm:text-base leading-relaxed max-w-[440px] mx-auto mb-9 sm:mb-10"
            style={{ color: 'var(--text-secondary)' }}
          >
            {contact.subtitle}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            <a
              href={getSafeHref(contact.whatsappUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="portfolio-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-sm text-sm font-semibold whitespace-nowrap"
            >
              <span>{contact.whatsappLabel}</span>
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
            </a>

            <a
              href="/api/vcard"
              download
              className="portfolio-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-sm text-sm font-semibold whitespace-nowrap"
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>{contact.vcfLabel}</span>
            </a>
          </div>
        </ParallaxLayer>
      </SectionShell>

      {/* Minimal Footer with Admin Panel Access */}
      <footer
        className="border-t py-8 px-5 sm:px-10 lg:px-16"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="max-w-[1240px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {contact.footerNote}
          </p>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 text-xs font-medium transition-colors hover:text-white cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin Panel</span>
          </button>
        </div>
      </footer>

      {/* Floating Scroll-to-Top Accent Square Button */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Back to top"
        className="portfolio-btn floating-control fixed bottom-5 right-5 z-30 w-10 h-10 rounded-sm flex items-center justify-center cursor-pointer"
      >
        <ChevronUp className="w-5 h-5" />
      </button>
    </>
  );
}
