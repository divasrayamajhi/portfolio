import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { SelectedWorkConfig, WorkProject } from '../../types/portfolio.ts';
import { getSafeHref } from '../../utils/themeStyle.ts';
import { KineticText } from './KineticText.tsx';
import { SectionShell } from './SectionShell.tsx';

interface SelectedWorkSectionProps {
  selectedWork: SelectedWorkConfig;
  onSelectProject: (slug: string) => void;
}

function WorkCover({ project }: { project: WorkProject }) {
  const [failed, setFailed] = useState(false);

  if (project.coverMode === 'image' && project.coverImageUrl && !failed) {
    return (
      <div
        className="w-full aspect-square overflow-hidden relative"
        style={{ backgroundColor: project.coverBgColor || '#111115' }}
      >
        <img
          src={getSafeHref(project.coverImageUrl)}
          alt={project.title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className="w-full aspect-square flex flex-col items-center justify-center p-6 sm:p-8 text-center transition-transform duration-500 ease-out group-hover:scale-[1.02]"
      style={{
        backgroundColor: project.coverBgColor || '#16161D',
        color: project.coverTextColor || '#FFFFFF',
      }}
    >
      <span className="font-wordmark text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-[0.08em] leading-tight break-words max-w-full">
        {project.coverWordmark || project.title}
      </span>
      {project.coverSubmark && (
        <span className="mt-3 text-[10px] sm:text-[11px] font-mono-kicker uppercase tracking-[0.2em] opacity-80">
          {project.coverSubmark}
        </span>
      )}
    </div>
  );
}

export function SelectedWorkSection({
  selectedWork,
  onSelectProject,
}: SelectedWorkSectionProps) {
  return (
    <SectionShell
      id="work"
      background={selectedWork.background}
      className="py-20 sm:py-28 lg:py-32 px-5 sm:px-10 lg:px-16 scroll-mt-16"
    >
      <div className="w-full max-w-[1240px] mx-auto">
        <p
          className="font-mono-kicker text-xs uppercase mb-5"
          style={{ color: 'var(--accent)' }}
        >
          {selectedWork.kicker}
        </p>

        <div className="mb-12 sm:mb-14">
          <KineticText
            as="h2"
            lines={[selectedWork.headingLine1, selectedWork.headingLine2]}
            styleConfig={selectedWork.headingStyle}
            baseColor="var(--text-primary)"
            baseFontSize="clamp(2.75rem, 5.5vw, 5.1rem)"
            align="left"
            className="uppercase"
            imageMaxHeightClass="max-h-24 sm:max-h-32"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
          {selectedWork.projects.map((project) => (
            <article
              key={project.id}
              onClick={() => onSelectProject(project.slug)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProject(project.slug);
                }
              }}
              tabIndex={0}
              role="button"
              data-cursor="interactive"
              aria-label={`Open project ${project.title}`}
              className="group flex flex-col border overflow-hidden cursor-pointer transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                outlineColor: 'var(--accent)',
              }}
            >
              <div
                className="overflow-hidden border-b"
                style={{ borderColor: 'var(--border)' }}
              >
                <WorkCover project={project} />
              </div>

              <div className="flex flex-col flex-1 p-5 sm:p-7">
                <p
                  className="font-mono-kicker text-[11px] uppercase mb-3"
                  style={{ color: 'var(--accent)' }}
                >
                  {project.category}
                </p>

                <h3
                  className="text-base sm:text-lg font-bold tracking-tight mb-2.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {project.title}
                </h3>

                <p
                  className="text-sm leading-relaxed mb-6 flex-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {project.shortDescription}
                </p>

                <div
                  className="inline-flex items-center gap-1.5 text-sm font-medium transition-colors duration-150 group-hover:text-white"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{project.exploreLabel || 'Explore More.'}</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}
