import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_PORTFOLIO } from './data/defaultPortfolio.ts';
import type { PortfolioData } from './types/portfolio.ts';
import { buildBackgroundLayer, buildThemeCssVars, getSafeHref } from './utils/themeStyle.ts';
import { enableSmoothScroll, smoothScrollToSection } from './utils/smoothParallax.ts';
import { CustomCursor } from './components/public/CustomCursor.tsx';
import { EntryGate } from './components/public/EntryGate.tsx';
import { PublicNav } from './components/public/PublicNav.tsx';
import { HeroSection } from './components/public/HeroSection.tsx';
import { AboutSection } from './components/public/AboutSection.tsx';
import { CapabilitiesSection } from './components/public/CapabilitiesSection.tsx';
import { SelectedWorkSection } from './components/public/SelectedWorkSection.tsx';
import { ProjectDetailView } from './components/public/ProjectDetailView.tsx';
import { BrandsAndContactSection } from './components/public/BrandsAndContactSection.tsx';
import { SpatialBackdrop } from './components/public/SpatialMotion.tsx';
import { AdminAuthGate } from './components/admin/AdminAuthGate.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';

type AppRoute =
  | { view: 'public' }
  | { view: 'project'; slug: string }
  | { view: 'admin' };

function parseLocationRoute(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin' || path.startsWith('/admin/')) {
    return { view: 'admin' };
  }
  if (path.startsWith('/work/')) {
    const slug = decodeURIComponent(path.slice('/work/'.length));
    if (slug) return { view: 'project', slug };
  }
  return { view: 'public' };
}

type EntryPhase = 'locked' | 'transitioning' | 'entered';

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseLocationRoute());
  const [portfolio, setPortfolio] = useState<PortfolioData>(DEFAULT_PORTFOLIO);
  const [loading, setLoading] = useState(true);

  // Strict Entry Gate lifecycle:
  // 'locked'        -> ONLY EntryGate is visible (main site not mounted)
  // 'transitioning' -> EntryGate performs smooth parallax curtain exit while main site rises in
  // 'entered'       -> EntryGate is completely unmounted and never visible again
  const [entryPhase, setEntryPhase] = useState<EntryPhase>('locked');

  // Admin session kept strictly in React memory (never persisted to localStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [adminUsername, setAdminUsername] = useState<string>('');

  const navigate = useCallback((nextPath: string, nextRoute: AppRoute) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(parseLocationRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadPortfolio() {
      try {
        const res = await fetch('/api/portfolio');
        if (res.ok && active) {
          const data = (await res.json()) as PortfolioData;
          setPortfolio(data);
        }
      } catch {
        // Keep default fallback portfolio seamlessly
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPortfolio();
    return () => {
      active = false;
    };
  }, []);

  const themeStyle = useMemo(
    () => buildThemeCssVars(portfolio.theme),
    [portfolio.theme]
  );

  const siteBg = useMemo(
    () =>
      buildBackgroundLayer(
        portfolio.theme.siteBackground,
        portfolio.theme.backgroundColor
      ),
    [portfolio.theme.siteBackground, portfolio.theme.backgroundColor]
  );

  // Sync root document background color with CMS theme
  useEffect(() => {
    document.documentElement.style.backgroundColor = portfolio.theme.backgroundColor;
    document.body.style.backgroundColor = portfolio.theme.backgroundColor;
  }, [portfolio.theme.backgroundColor]);

  // Sync website title, favicon, and SEO/social metadata from CMS siteMeta
  useEffect(() => {
    const meta = portfolio.siteMeta;
    if (!meta) return;

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!content) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const upsertLink = (rel: string, href: string, type?: string) => {
      let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!href || href === '#') {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
      if (type) {
        el.setAttribute('type', type);
      } else {
        el.removeAttribute('type');
      }
    };

    if (meta.siteTitle) {
      document.title = meta.siteTitle;
    }

    upsertMeta('name', 'description', meta.metaDescription || '');
    upsertMeta('name', 'keywords', meta.metaKeywords || '');
    upsertMeta('name', 'author', meta.author || '');
    upsertMeta('name', 'theme-color', meta.themeColor || '');
    upsertMeta('property', 'og:title', meta.siteTitle || '');
    upsertMeta('property', 'og:description', meta.metaDescription || '');
    upsertMeta('name', 'twitter:title', meta.siteTitle || '');
    upsertMeta('name', 'twitter:description', meta.metaDescription || '');

    const safeOgImage = meta.ogImageUrl ? getSafeHref(meta.ogImageUrl) : '';
    upsertMeta('property', 'og:image', safeOgImage !== '#' ? safeOgImage : '');
    upsertMeta('name', 'twitter:image', safeOgImage !== '#' ? safeOgImage : '');

    const safeCanonical = meta.canonicalUrl ? getSafeHref(meta.canonicalUrl) : '';
    upsertLink('canonical', safeCanonical);

    const safeFavicon = meta.faviconUrl ? getSafeHref(meta.faviconUrl) : '';
    if (safeFavicon && safeFavicon !== '#') {
      const lowerFav = safeFavicon.split(/[?#]/)[0].toLowerCase();
      const favType = lowerFav.endsWith('.ico')
        ? 'image/x-icon'
        : lowerFav.endsWith('.webp')
          ? 'image/webp'
          : lowerFav.endsWith('.jpg') || lowerFav.endsWith('.jpeg')
            ? 'image/jpeg'
            : lowerFav.endsWith('.gif')
              ? 'image/gif'
              : 'image/png';
      upsertLink('icon', safeFavicon, favType);
      upsertLink('shortcut icon', safeFavicon, favType);
    }

    const safeAppleIcon = meta.appleTouchIconUrl
      ? getSafeHref(meta.appleTouchIconUrl)
      : safeFavicon;
    if (safeAppleIcon && safeAppleIcon !== '#') {
      upsertLink('apple-touch-icon', safeAppleIcon);
    }
  }, [portfolio.siteMeta]);

  // Complete EntryGate unmount after parallax transition finishes
  useEffect(() => {
    if (entryPhase !== 'transitioning') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => {
        setEntryPhase('entered');
      },
      prefersReduced ? 0 : 760
    );
    return () => window.clearTimeout(timer);
  }, [entryPhase]);

  // Enable silky inertial smooth scrolling on public portfolio views once entered
  useEffect(() => {
    const publicScrollable =
      route.view === 'project' ||
      (route.view === 'public' && (!portfolio.entryGate.enabled || entryPhase === 'entered'));
    if (!publicScrollable) return;
    return enableSmoothScroll();
  }, [route.view, portfolio.entryGate.enabled, entryPhase]);

  const handleEnterPortfolio = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setEntryPhase('transitioning');
  }, []);

  const handleNavigateSection = useCallback(
    (sectionId: string) => {
      setEntryPhase('entered');
      if (route.view !== 'public') {
        navigate('/', { view: 'public' });
        setTimeout(() => {
          smoothScrollToSection(sectionId);
        }, 90);
        return;
      }
      smoothScrollToSection(sectionId);
    },
    [route.view, navigate]
  );

  const handleSelectProject = useCallback(
    (slug: string) => {
      setEntryPhase('entered');
      navigate(`/work/${encodeURIComponent(slug)}`, { view: 'project', slug });
    },
    [navigate]
  );

  const handleOpenAdmin = useCallback(() => {
    navigate('/admin', { view: 'admin' });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [navigate]);

  const handleReturnPublic = useCallback(() => {
    navigate('/', { view: 'public' });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [navigate]);

  const handleAdminLogout = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    setAuthToken('');
    setAdminUsername('');
  }, [authToken]);

  // LAYER 2: ADMIN PANEL (native cursor always active in CMS)
  if (route.view === 'admin') {
    if (!authToken) {
      return (
        <AdminAuthGate
          onAuthenticated={(token, user) => {
            setAuthToken(token);
            setAdminUsername(user);
          }}
          onReturnPublic={handleReturnPublic}
        />
      );
    }

    return (
      <AdminDashboard
        portfolio={portfolio}
        authToken={authToken}
        username={adminUsername}
        onPortfolioUpdated={setPortfolio}
        onPreviewPublic={handleReturnPublic}
        onLogout={handleAdminLogout}
      />
    );
  }

  // LAYER 1: PUBLIC PORTFOLIO WEBSITE
  const brandWordmark = `${portfolio.hero.nameLine1} ${portfolio.hero.nameLine2}`.trim();
  const showEntryGate = portfolio.entryGate.enabled && entryPhase !== 'entered';
  const isSiteRevealed = !portfolio.entryGate.enabled || entryPhase !== 'locked';

  if (route.view === 'project') {
    const project =
      portfolio.selectedWork.projects.find((p) => p.slug === route.slug) ||
      portfolio.selectedWork.projects[0];

    return (
      <div
        style={{ ...themeStyle, ...siteBg.containerStyle }}
        className="portfolio-canvas min-h-screen relative"
      >
        {siteBg.hasOverlay && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0"
            style={siteBg.overlayStyle}
          />
        )}
        <SpatialBackdrop />
        <CustomCursor config={portfolio.theme.cursor} />
        <div className="relative z-10">
          <PublicNav
            brandName={brandWordmark}
            connectLabel={portfolio.hero.connectButtonText}
            alwaysVisible
            onNavigateSection={handleNavigateSection}
            onBackHome={handleReturnPublic}
          />
          {project ? (
            <ProjectDetailView
              project={project}
              allProjects={portfolio.selectedWork.projects}
              onBack={() => handleNavigateSection('work')}
              onSelectProject={handleSelectProject}
            />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ ...themeStyle, ...siteBg.containerStyle }}
      className={`portfolio-canvas relative ${
        showEntryGate && entryPhase === 'locked'
          ? 'h-[100dvh] overflow-hidden'
          : 'min-h-screen'
      }`}
    >
      {siteBg.hasOverlay && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={siteBg.overlayStyle}
        />
      )}

      {isSiteRevealed && <SpatialBackdrop />}

      <CustomCursor config={portfolio.theme.cursor} />

      {/* Entry Gate — visible exclusively before pressing Enter; exits smoothly and unmounts completely */}
      {showEntryGate && (
        <EntryGate
          config={portfolio.entryGate}
          isExiting={entryPhase === 'transitioning'}
          siteBgStyle={siteBg.containerStyle}
          siteOverlayStyle={siteBg.overlayStyle}
          hasSiteOverlay={siteBg.hasOverlay}
          onEnter={handleEnterPortfolio}
          onOpenAdmin={handleOpenAdmin}
        />
      )}

      {/* Main portfolio — renders ONLY after Enter is pressed (or if Entry Gate is disabled) */}
      {isSiteRevealed && (
        <div
          className="relative z-10 transition-all duration-700 ease-out"
          style={{
            opacity: entryPhase === 'transitioning' ? 0.96 : 1,
            transform:
              entryPhase === 'transitioning'
                ? 'translate3d(0, 18px, 0)'
                : 'translate3d(0, 0, 0)',
          }}
        >
          <PublicNav
            brandName={brandWordmark}
            connectLabel={portfolio.hero.connectButtonText}
            alwaysVisible
            onNavigateSection={handleNavigateSection}
          />

          <main aria-busy={loading}>
            <HeroSection
              hero={portfolio.hero}
              capabilities={portfolio.capabilities.groups}
              contact={portfolio.contact}
              onConnect={() => handleNavigateSection('contact')}
            />

            <AboutSection about={portfolio.about} />

            <CapabilitiesSection capabilities={portfolio.capabilities} />

            <SelectedWorkSection
              selectedWork={portfolio.selectedWork}
              onSelectProject={handleSelectProject}
            />

            <BrandsAndContactSection
              brands={portfolio.brands}
              testimonials={portfolio.testimonials}
              contact={portfolio.contact}
              onOpenAdmin={handleOpenAdmin}
            />
          </main>
        </div>
      )}
    </div>
  );
}
