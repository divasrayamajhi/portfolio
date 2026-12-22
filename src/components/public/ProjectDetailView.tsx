import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import type { MediaAssetItem, WorkProject } from '../../types/portfolio.ts';
import { getSafeHref } from '../../utils/themeStyle.ts';
import { ParallaxLayer, SpatialCard } from './SpatialMotion.tsx';

interface ProjectDetailViewProps {
  project: WorkProject;
  allProjects: WorkProject[];
  onBack: () => void;
  onSelectProject: (slug: string) => void;
}

function isPdfItem(item: MediaAssetItem): boolean {
  if (item.kind === 'pdf') return true;
  return (item.url || '').split(/[?#]/)[0].toLowerCase().endsWith('.pdf');
}

function EmbeddedPdfViewer({
  item,
  onExpand,
}: {
  item: MediaAssetItem;
  onExpand: (item: MediaAssetItem) => void;
}) {
  const [tallMode, setTallMode] = useState(false);
  const safeUrl = getSafeHref(item.url);

  if (!item.url || safeUrl === '#') {
    return (
      <div
        className="w-full min-h-[320px] rounded-xl border flex flex-col items-center justify-center p-8 text-center"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: item.bgColor || 'var(--surface)',
        }}
      >
        <FileText className="w-8 h-8 mb-3" style={{ color: 'var(--accent)' }} />
        <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          {item.caption || 'PDF Document Slot'}
        </p>
        <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
          Upload a PDF document in Admin Panel
        </p>
      </div>
    );
  }

  const embedSrc = safeUrl.includes('#')
    ? safeUrl
    : `${safeUrl}#toolbar=1&navpanes=0&view=FitH`;

  const rawFilename = safeUrl.split(/[?#]/)[0].split('/').pop() || 'Project Document.pdf';
  let decodedFilename = rawFilename;
  try {
    decodedFilename = decodeURIComponent(rawFilename);
  } catch {
    decodedFilename = rawFilename;
  }

  const displayTitle = item.caption || decodedFilename;

  return (
    <figure className="w-full">
      <div
        className="floating-surface w-full rounded-xl border overflow-hidden flex flex-col"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'var(--surface)',
        }}
      >
        {/* Inbuilt PDF Viewer Toolbar */}
        <div
          className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'color-mix(in srgb, var(--surface) 88%, var(--bg))',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-md border flex items-center justify-center shrink-0"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
            >
              <FileText className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            </div>
            <div className="min-w-0">
              <p
                className="text-xs sm:text-sm font-semibold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {displayTitle}
              </p>
              <p
                className="font-mono-kicker text-[10px] uppercase"
                style={{ color: 'var(--accent)' }}
              >
                INBUILT PDF VIEWER
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTallMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[11px] font-medium hover:opacity-85 transition-opacity cursor-pointer"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg)',
              }}
            >
              {tallMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{tallMode ? 'Compact' : 'Taller'}</span>
            </button>

            <button
              type="button"
              onClick={() => onExpand({ ...item, kind: 'pdf' })}
              aria-label="Open PDF in fullscreen viewer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[11px] font-medium hover:opacity-85 transition-opacity cursor-pointer"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg)',
              }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>

            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[11px] font-medium hover:opacity-85 transition-opacity"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg)',
              }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Tab</span>
            </a>

            <a
              href={safeUrl}
              download
              className="portfolio-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-[11px] font-semibold uppercase tracking-wider"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </div>
        </div>

        {/* Embedded Interactive PDF Viewport */}
        <div
          className={`w-full bg-[#1a1a22] transition-all duration-300 ${
            tallMode ? 'h-[85vh] min-h-[620px]' : 'h-[65vh] sm:h-[74vh] min-h-[460px]'
          }`}
        >
          <iframe
            src={embedSrc}
            title={displayTitle}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
      {item.caption && (
        <figcaption className="mt-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          {item.caption}
        </figcaption>
      )}
    </figure>
  );
}

function MediaFrame({
  item,
  aspectClass,
  onOpenLightbox,
}: {
  item: MediaAssetItem;
  aspectClass: string;
  onOpenLightbox: (item: MediaAssetItem) => void;
}) {
  const [failed, setFailed] = useState(false);
  const safeUrl = getSafeHref(item.url);

  if (isPdfItem(item)) {
    return <EmbeddedPdfViewer item={item} onExpand={onOpenLightbox} />;
  }

  if (!item.url || failed) {
    return (
      <div
        className={`w-full ${aspectClass} rounded-xl border flex flex-col items-center justify-center p-6 text-center`}
        style={{
          borderColor: 'var(--border)',
          backgroundColor: item.bgColor || 'var(--surface)',
        }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          {item.caption || 'Media Slot'}
        </p>
        <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
          Upload image, video, or PDF in Admin Panel
        </p>
      </div>
    );
  }

  if (item.kind === 'video') {
    return (
      <figure className="w-full">
        <div
          className={`floating-surface w-full ${aspectClass} rounded-xl border overflow-hidden bg-black`}
          style={{ borderColor: 'var(--border)' }}
        >
          <video
            src={safeUrl}
            poster={item.posterUrl ? getSafeHref(item.posterUrl) : undefined}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        </div>
        {item.caption && (
          <figcaption className="mt-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {item.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure className="w-full group">
      <SpatialCard
        tiltMax={3.4}
        liftPx={6}
        role="button"
        tabIndex={0}
        onClick={() => onOpenLightbox(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenLightbox(item);
          }
        }}
        className={`relative w-full ${aspectClass} rounded-xl border cursor-pointer bg-black`}
        style={{ borderColor: 'var(--border)' }}
      >
        <img
          src={safeUrl}
          alt={item.caption || 'Project visual'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        <div className="absolute top-3 right-3 z-10 p-2 rounded-md bg-black/65 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          <Maximize2 className="w-4 h-4" />
        </div>
      </SpatialCard>
      {item.caption && (
        <figcaption className="mt-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          {item.caption}
        </figcaption>
      )}
    </figure>
  );
}

export function ProjectDetailView({
  project,
  allProjects,
  onBack,
  onSelectProject,
}: ProjectDetailViewProps) {
  const [lightboxItem, setLightboxItem] = useState<MediaAssetItem | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [project.slug]);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxItem]);

  const currentIdx = allProjects.findIndex((p) => p.slug === project.slug);
  const nextProject =
    allProjects.length > 1
      ? allProjects[(currentIdx + 1) % allProjects.length]
      : null;

  return (
    <main className="min-h-screen pt-24 pb-28 px-6 sm:px-10 lg:px-16">
      <div className="w-full max-w-[1160px] mx-auto">
        {/* Back breadcrumb bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium transition-colors hover:text-white cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Selected Work</span>
          </button>

          <div
            className="flex flex-wrap items-center gap-3 text-xs font-mono-kicker uppercase"
            style={{ color: 'var(--text-secondary)' }}
          >
            {project.client && <span>{project.client}</span>}
            {project.client && project.year && <span aria-hidden="true">·</span>}
            {project.year && <span className="tabular-nums">{project.year}</span>}
            {project.role && (
              <>
                <span aria-hidden="true">·</span>
                <span>{project.role}</span>
              </>
            )}
          </div>
        </div>

        {/* Optional High-Res Media Notice Banner (matching screenshot 10.32.22) */}
        {project.showNoticeBanner && project.noticeText && (
          <div className="mb-10 pb-5 border-b" style={{ borderColor: project.noticeColor || 'var(--accent)' }}>
            <p
              className="font-display-condensed text-xl sm:text-2xl uppercase tracking-wider mb-1.5"
              style={{ color: project.noticeColor || '#22C55E' }}
            >
              {project.noticeTitle || 'MEDIA NOTE'}
            </p>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {project.noticeText}
            </p>
          </div>
        )}

        {/* Project Headline & Intro */}
        <ParallaxLayer speed={-0.09} maxShift={18} desktopOnly>
          <header className="mb-14">
            <p
              className="font-mono-kicker text-xs uppercase mb-4"
              style={{ color: 'var(--accent)' }}
            >
              {project.category}
            </p>
            <h1
              className="font-display-condensed uppercase mb-5"
              style={{
                color: 'var(--text-primary)',
                fontSize: 'clamp(2.5rem, 5.5vw, 4.75rem)',
              }}
            >
              {project.detailHeadline || project.title}
            </h1>
            <p
              className="text-base sm:text-lg leading-relaxed max-w-[780px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {project.detailIntro || project.shortDescription}
            </p>
          </header>
        </ParallaxLayer>

        {/* Modular Editable Project Content Blocks */}
        <div className="space-y-16">
          {project.blocks.map((block) => {
            if (block.type === 'narrative_text') {
              return (
                <SpatialCard
                  key={block.id}
                  as="section"
                  tiltMax={2.2}
                  liftPx={5}
                  className="portfolio-surface border rounded-xl p-7 sm:p-10"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {block.heading && (
                    <h2
                      className="text-xl sm:text-2xl font-bold mb-4"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {block.heading}
                    </h2>
                  )}
                  {block.body && (
                    <p
                      className="text-sm sm:text-base leading-[1.8] max-w-[72ch] whitespace-pre-line"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {block.body}
                    </p>
                  )}
                </SpatialCard>
              );
            }

            if (block.type === 'vertical_reels') {
              return (
                <section key={block.id} className="space-y-6">
                  {(block.heading || block.body) && (
                    <div>
                      {block.heading && (
                        <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                          {block.heading}
                        </h2>
                      )}
                      {block.body && (
                        <p className="text-sm sm:text-base mt-2 max-w-[70ch]" style={{ color: 'var(--text-secondary)' }}>
                          {block.body}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {block.items.map((item) => (
                      <MediaFrame
                        key={item.id}
                        item={item}
                        aspectClass="aspect-[9/16]"
                        onOpenLightbox={setLightboxItem}
                      />
                    ))}
                  </div>
                </section>
              );
            }

            if (block.type === 'two_column_media') {
              return (
                <section key={block.id} className="space-y-6">
                  {(block.heading || block.body) && (
                    <div>
                      {block.heading && (
                        <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                          {block.heading}
                        </h2>
                      )}
                      {block.body && (
                        <p className="text-sm sm:text-base mt-2 max-w-[70ch]" style={{ color: 'var(--text-secondary)' }}>
                          {block.body}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {block.items.map((item) => (
                      <MediaFrame
                        key={item.id}
                        item={item}
                        aspectClass="aspect-[4/3]"
                        onOpenLightbox={setLightboxItem}
                      />
                    ))}
                  </div>
                </section>
              );
            }

            if (block.type === 'pdf_document') {
              return (
                <section key={block.id} className="space-y-6">
                  {(block.heading || block.body) && (
                    <div>
                      {block.heading && (
                        <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                          {block.heading}
                        </h2>
                      )}
                      {block.body && (
                        <p className="text-sm sm:text-base mt-2 max-w-[72ch]" style={{ color: 'var(--text-secondary)' }}>
                          {block.body}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="space-y-8">
                    {block.items.map((item) => (
                      <EmbeddedPdfViewer
                        key={item.id}
                        item={item}
                        onExpand={setLightboxItem}
                      />
                    ))}
                  </div>
                </section>
              );
            }

            // hero_banner or widescreen_media
            return (
              <section key={block.id} className="space-y-6">
                {(block.heading || block.body) && (
                  <div>
                    {block.heading && (
                      <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                        {block.heading}
                      </h2>
                    )}
                    {block.body && (
                      <p className="text-sm sm:text-base mt-2 max-w-[72ch]" style={{ color: 'var(--text-secondary)' }}>
                        {block.body}
                      </p>
                    )}
                  </div>
                )}
                <div className="space-y-6">
                  {block.items.map((item) => (
                    <MediaFrame
                      key={item.id}
                      item={item}
                      aspectClass="aspect-video"
                      onOpenLightbox={setLightboxItem}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* Next Project Footer Strip */}
        {nextProject && (
          <div
            className="mt-20 pt-10 border-t flex flex-wrap items-center justify-between gap-6"
            style={{ borderColor: 'var(--border)' }}
          >
            <div>
              <p className="font-mono-kicker text-xs uppercase mb-2" style={{ color: 'var(--accent)' }}>
                NEXT SELECTED WORK
              </p>
              <p className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {nextProject.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectProject(nextProject.slug)}
              className="portfolio-btn inline-flex items-center gap-2.5 px-6 py-3.5 rounded-sm text-xs font-semibold uppercase tracking-[0.16em] cursor-pointer whitespace-nowrap"
            >
              <span>View Project</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxItem && !isPdfItem(lightboxItem) && lightboxItem.kind === 'image' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded media view"
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8"
          onClick={() => setLightboxItem(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            aria-label="Close lightbox"
            className="absolute top-6 right-6 p-2.5 rounded-md border bg-black/70 text-white hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={getSafeHref(lightboxItem.url)}
            alt={lightboxItem.caption || 'Expanded project image'}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[82vh] object-contain rounded-lg border"
            style={{ borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          />
          {lightboxItem.caption && (
            <p className="mt-4 text-sm text-center max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
              {lightboxItem.caption}
            </p>
          )}
        </div>
      )}

      {/* Fullscreen Inbuilt PDF Reader Modal */}
      {lightboxItem && isPdfItem(lightboxItem) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen PDF viewer"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="floating-surface w-full max-w-6xl h-[90vh] rounded-xl border overflow-hidden flex flex-col"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 sm:px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <p
                  className="text-sm font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {lightboxItem.caption || 'PDF Document'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={getSafeHref(lightboxItem.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-medium hover:opacity-85"
                  style={{
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                    backgroundColor: 'var(--bg)',
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in New Tab</span>
                </a>
                <a
                  href={getSafeHref(lightboxItem.url)}
                  download
                  className="portfolio-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-xs font-semibold uppercase tracking-wider"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Close PDF viewer"
                  className="p-2 rounded-sm border hover:opacity-80 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={
                getSafeHref(lightboxItem.url).includes('#')
                  ? getSafeHref(lightboxItem.url)
                  : `${getSafeHref(lightboxItem.url)}#toolbar=1&navpanes=0&view=FitH`
              }
              title={lightboxItem.caption || 'Fullscreen PDF document'}
              className="w-full flex-1 border-0 bg-white"
            />
          </div>
        </div>
      )}
    </main>
  );
}
