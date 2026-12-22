import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface PublicNavProps {
  brandName: string;
  connectLabel: string;
  alwaysVisible?: boolean;
  onNavigateSection: (sectionId: string) => void;
  onBackHome?: () => void;
}

const NAV_LINKS = [
  { id: 'about', label: 'About' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'work', label: 'Work' },
  { id: 'brands', label: 'Brands' },
  { id: 'testimonials', label: 'Reviews' },
];

export function PublicNav({
  brandName,
  connectLabel,
  alwaysVisible = false,
  onNavigateSection,
  onBackHome,
}: PublicNavProps) {
  const [visible, setVisible] = useState(alwaysVisible);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 18);
      if (!alwaysVisible) {
        const threshold = Math.max(200, window.innerHeight * 0.52);
        setVisible(window.scrollY >= threshold);
      }
    };
    if (alwaysVisible) {
      setVisible(true);
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [alwaysVisible]);

  const handleLinkClick = (id: string) => {
    setMobileMenuOpen(false);
    onNavigateSection(id);
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        visible
          ? 'translate-y-0 opacity-100'
          : '-translate-y-full opacity-0 pointer-events-none'
      }`}
      style={{
        backgroundColor: scrolled
          ? 'color-mix(in srgb, var(--bg) 86%, transparent)'
          : 'color-mix(in srgb, var(--bg) 90%, transparent)',
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid var(--border)',
        boxShadow: scrolled
          ? '0 10px 36px -14px rgba(0, 0, 0, 0.78), 0 1px 0 rgba(255, 255, 255, 0.05) inset'
          : 'none',
      }}
    >
      <div className="max-w-[1280px] mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            if (onBackHome) {
              onBackHome();
            } else {
              onNavigateSection('hero-start');
            }
          }}
          className="font-wordmark text-xs sm:text-sm md:text-base font-bold uppercase tracking-[0.12em] whitespace-nowrap shrink-0 truncate max-w-[185px] sm:max-w-none cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
        >
          {brandName}
        </button>

        {/* Zone 2: 5 clean single-line navigation links (Desktop) */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium"
          style={{ color: 'var(--text-secondary)' }}
        >
          {NAV_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleLinkClick(item.id)}
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-white cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary CTA button (Desktop) + Mobile Menu Trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleLinkClick('contact')}
            className="portfolio-btn px-4 sm:px-5 py-2.5 rounded-sm text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {connectLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 rounded-sm border cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
              backgroundColor: 'var(--surface)',
            }}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t px-5 py-4 space-y-1"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--bg)',
          }}
        >
          {NAV_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleLinkClick(item.id)}
              className="w-full text-left px-3 py-3 rounded-sm text-sm font-medium transition-colors hover:bg-white/5 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
