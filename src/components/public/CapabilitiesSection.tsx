import type { CapabilitiesConfig } from '../../types/portfolio.ts';
import { KineticText } from './KineticText.tsx';
import { SectionShell } from './SectionShell.tsx';
import { ParallaxLayer, SpatialCard } from './SpatialMotion.tsx';

interface CapabilitiesSectionProps {
  capabilities: CapabilitiesConfig;
}

const COLUMN_PARALLAX_SPEEDS = [0.06, 0.2, 0.12];

export function CapabilitiesSection({ capabilities }: CapabilitiesSectionProps) {
  return (
    <SectionShell
      id="capabilities"
      background={capabilities.background}
      className="py-20 sm:py-28 lg:py-32 px-5 sm:px-10 lg:px-16 scroll-mt-16"
    >
      <div className="w-full max-w-[1240px] mx-auto">
        <ParallaxLayer speed={-0.1} maxShift={18} desktopOnly>
          <p
            className="font-mono-kicker text-xs uppercase mb-5"
            style={{ color: 'var(--accent)' }}
          >
            {capabilities.kicker}
          </p>

          <div className="mb-12 sm:mb-14">
            <KineticText
              as="h2"
              lines={[capabilities.headingLine1, capabilities.headingLine2]}
              styleConfig={capabilities.headingStyle}
              baseColor="var(--text-primary)"
              baseFontSize="clamp(2.75rem, 5.5vw, 5.1rem)"
              align="left"
              className="uppercase"
              imageMaxHeightClass="max-h-24 sm:max-h-32"
            />
          </div>
        </ParallaxLayer>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {capabilities.groups.map((group, idx) => (
            <ParallaxLayer
              key={group.id}
              speed={COLUMN_PARALLAX_SPEEDS[idx % COLUMN_PARALLAX_SPEEDS.length]}
              maxShift={24}
              desktopOnly
              className="h-full"
            >
              <SpatialCard
                tiltMax={4.2}
                liftPx={7}
                className="portfolio-surface rounded-md border p-6 sm:p-8"
                style={{
                  borderColor: 'var(--border)',
                }}
              >
                <h3
                  className="font-mono-kicker text-xs uppercase mb-5"
                  style={{ color: 'var(--accent)' }}
                >
                  {group.title}
                </h3>

                <ul className="space-y-2.5">
                  {group.items.map((item, itemIdx) => (
                    <li
                      key={itemIdx}
                      className="flex items-start gap-3 text-sm sm:text-[15px] leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 w-1 h-1 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--text-secondary)' }}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </SpatialCard>
            </ParallaxLayer>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}
