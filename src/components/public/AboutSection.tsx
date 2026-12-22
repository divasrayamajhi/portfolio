import { useState } from 'react';
import type { AboutConfig } from '../../types/portfolio.ts';
import { getSafeHref } from '../../utils/themeStyle.ts';
import { KineticText } from './KineticText.tsx';
import { SectionShell } from './SectionShell.tsx';
import { ParallaxLayer, SpatialCard } from './SpatialMotion.tsx';

interface AboutSectionProps {
  about: AboutConfig;
}

export function AboutSection({ about }: AboutSectionProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <SectionShell
      id="about"
      background={about.background}
      className="py-20 sm:py-28 lg:py-32 px-5 sm:px-10 lg:px-16 scroll-mt-16"
    >
      <div className="w-full max-w-[1240px] mx-auto">
        <p
          className="font-mono-kicker text-xs uppercase mb-7 sm:mb-8"
          style={{ color: 'var(--accent)' }}
        >
          {about.kicker}
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-8 sm:gap-10 lg:gap-14">
          {/* Left: Floating hairline-bordered studio monochrome portrait with parallax + 3D tilt */}
          <ParallaxLayer speed={0.2} maxShift={34} desktopOnly className="lg:col-span-6">
            <SpatialCard
              tiltMax={3.6}
              liftPx={7}
              className="group w-full aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[440px] rounded-lg border flex items-center justify-center"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: '#050507',
              }}
            >
              {about.portraitUrl && !imgError ? (
                <img
                  src={getSafeHref(about.portraitUrl)}
                  alt={about.portraitAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover object-top grayscale contrast-110 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              ) : (
                <div className="p-10 text-center">
                  <p
                    className="font-display-condensed text-4xl uppercase tracking-wide"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    DIVAS RAYAMAJHI
                  </p>
                  <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
                    Portrait uploaded via Admin Panel
                  </p>
                </div>
              )}
            </SpatialCard>
          </ParallaxLayer>

          {/* Right: WHO I AM. + editorial bio paragraphs gliding on a softer parallax plane */}
          <ParallaxLayer
            speed={-0.1}
            maxShift={20}
            desktopOnly
            className="lg:col-span-6 flex flex-col justify-center min-w-0"
          >
            <div className="mb-7 sm:mb-8">
              <KineticText
                as="h2"
                lines={[about.headingLine1, about.headingLine2]}
                styleConfig={about.headingStyle}
                baseColor="var(--text-primary)"
                baseFontSize="clamp(2.75rem, 5.5vw, 5.1rem)"
                align="left"
                className="uppercase"
                imageMaxHeightClass="max-h-24 sm:max-h-32"
              />
            </div>

            <div className="space-y-5 sm:space-y-6 max-w-[540px]">
              {about.paragraphs.map((paragraph, index) => (
                <KineticText
                  key={index}
                  as="p"
                  lines={[paragraph]}
                  styleConfig={about.bodyStyle}
                  baseColor="var(--text-secondary)"
                  baseFontSize="clamp(0.94rem, 1.15vw, 1.02rem)"
                  align="left"
                />
              ))}
            </div>
          </ParallaxLayer>
        </div>
      </div>
    </SectionShell>
  );
}
