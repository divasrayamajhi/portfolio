export type FontFamilyOption =
  | 'Syncopate'
  | 'Anton'
  | 'Syne'
  | 'Oswald'
  | 'Playfair Display'
  | 'Plus Jakarta Sans'
  | 'JetBrains Mono';

export type BackgroundMode = 'inherit' | 'color' | 'image' | 'texture' | 'gradient';
export type TexturePreset =
  | 'architectural_grid'
  | 'fine_dots'
  | 'diagonal_lines'
  | 'crosshatch'
  | 'film_grain'
  | 'custom_upload';

export interface BackgroundConfig {
  mode: BackgroundMode;
  color: string;
  gradientTo?: string;
  gradientAngle?: number;
  imageUrl: string;
  texturePreset: TexturePreset;
  repeat: 'no-repeat' | 'repeat' | 'repeat-x' | 'repeat-y';
  size: 'cover' | 'contain' | 'auto' | 'custom';
  customSizePx: number;
  position: 'center' | 'top' | 'bottom';
  attachment: 'scroll' | 'fixed';
  overlayColor: string;
  overlayOpacity: number;
}

export type CursorStyleOption =
  | 'ring_dot'
  | 'solid_circle'
  | 'hollow_ring'
  | 'crosshair'
  | 'spotlight'
  | 'invert_blend'
  | 'magnetic_trail'
  | 'diamond';

export interface CursorConfig {
  enabled: boolean;
  style: CursorStyleOption;
  color: string;
  size: number;
  dotSize: number;
  hoverScale: number;
  smoothness: number;
  hideNativeCursor: boolean;
}

export type TextHoverEffect = 'pop_color' | 'lift_tilt' | 'magnetic_stretch' | 'none';
export type TextRenderMode = 'text' | 'image_fill' | 'image_replace';

export interface TextStyleConfig {
  fontFamily: FontFamilyOption;
  letterSpacing: number; // in em
  wordSpacing: number; // in em
  lineHeight: number;
  fontSizeScale: number; // multiplier 0.7 - 1.5
  hoverEffect: TextHoverEffect;
  idleWave: boolean;
  waveIntensity: 'subtle' | 'medium' | 'vivid';
  hoverColor: string;
  textMode: TextRenderMode;
  imageUrl: string;
}

export interface ThemeConfig {
  backgroundColor: string;
  surfaceColor: string;
  surfaceHoverColor: string;
  borderColor: string;
  buttonBgColor: string;
  buttonHoverColor: string;
  buttonTextColor: string;
  accentColor: string;
  textPrimaryColor: string;
  textSecondaryColor: string;
  haloColorStart: string;
  haloColorMid: string;
  haloColorEnd: string;
  displayFont: FontFamilyOption;
  bodyFont: FontFamilyOption;
  siteBackground: BackgroundConfig;
  cursor: CursorConfig;
}

export interface SiteMetaConfig {
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  author: string;
  faviconUrl: string;
  appleTouchIconUrl: string;
  ogImageUrl: string;
  themeColor: string;
  canonicalUrl: string;
}

export interface EntryGateConfig {
  enabled: boolean;
  nameLine1: string;
  nameLine2: string;
  leftRoleText: string;
  rightLocationText: string;
  enterButtonText: string;
  background: BackgroundConfig;
  nameStyle: TextStyleConfig;
  sideTextStyle: TextStyleConfig;
}

export interface HeroConfig {
  kicker: string;
  nameLine1: string;
  nameLine2: string;
  bio: string;
  resumeButtonText: string;
  resumeUrl: string;
  resumeSummary: string;
  connectButtonText: string;
  visualMode: 'halo' | 'image';
  customVisualUrl: string;
  background: BackgroundConfig;
  nameStyle: TextStyleConfig;
  bioStyle: TextStyleConfig;
}

export interface AboutConfig {
  kicker: string;
  headingLine1: string;
  headingLine2: string;
  portraitUrl: string;
  portraitAlt: string;
  paragraphs: string[];
  background: BackgroundConfig;
  headingStyle: TextStyleConfig;
  bodyStyle: TextStyleConfig;
}

export interface CapabilityGroup {
  id: string;
  title: string;
  items: string[];
}

export interface CapabilitiesConfig {
  kicker: string;
  headingLine1: string;
  headingLine2: string;
  groups: CapabilityGroup[];
  background: BackgroundConfig;
  headingStyle: TextStyleConfig;
}

export type MediaItemKind = 'image' | 'video' | 'pdf';

export interface MediaAssetItem {
  id: string;
  kind: MediaItemKind;
  url: string;
  caption?: string;
  posterUrl?: string;
  bgColor?: string;
}

export type ProjectBlockType =
  | 'hero_banner'
  | 'vertical_reels'
  | 'widescreen_media'
  | 'two_column_media'
  | 'narrative_text'
  | 'pdf_document';

export interface ProjectContentBlock {
  id: string;
  type: ProjectBlockType;
  heading?: string;
  body?: string;
  items: MediaAssetItem[];
}

export interface WorkProject {
  id: string;
  slug: string;
  title: string;
  category: string;
  shortDescription: string;
  exploreLabel: string;
  client: string;
  year: string;
  role: string;
  coverMode: 'image' | 'brand_card';
  coverImageUrl: string;
  coverBgColor: string;
  coverTextColor: string;
  coverWordmark: string;
  coverSubmark?: string;
  showNoticeBanner: boolean;
  noticeTitle: string;
  noticeText: string;
  noticeColor: string;
  detailHeadline: string;
  detailIntro: string;
  blocks: ProjectContentBlock[];
}

export interface SelectedWorkConfig {
  kicker: string;
  headingLine1: string;
  headingLine2: string;
  projects: WorkProject[];
  background: BackgroundConfig;
  headingStyle: TextStyleConfig;
}

export interface BrandItem {
  id: string;
  name: string;
  logoUrl: string;
  displayText: string;
  accentColor: string;
}

export interface BrandsConfig {
  kicker: string;
  headingLine1: string;
  headingLine2: string;
  items: BrandItem[];
  background: BackgroundConfig;
  headingStyle: TextStyleConfig;
}

export interface TestimonialItem {
  id: string;
  name: string;
  company: string;
  quote: string;
  avatarUrl: string;
}

export interface TestimonialsConfig {
  kicker: string;
  headingLine1: string;
  headingLine2: string;
  items: TestimonialItem[];
  background: BackgroundConfig;
  headingStyle: TextStyleConfig;
}

export interface ContactConfig {
  kicker: string;
  headingLine1: string;
  headingLine2: string;
  subtitle: string;
  whatsappLabel: string;
  whatsappUrl: string;
  vcfLabel: string;
  vcard: {
    fullName: string;
    title: string;
    organization: string;
    phone: string;
    email: string;
    city: string;
    country: string;
    website: string;
  };
  footerNote: string;
  background: BackgroundConfig;
  headingStyle: TextStyleConfig;
}

export interface PortfolioData {
  siteMeta: SiteMetaConfig;
  theme: ThemeConfig;
  entryGate: EntryGateConfig;
  hero: HeroConfig;
  about: AboutConfig;
  capabilities: CapabilitiesConfig;
  selectedWork: SelectedWorkConfig;
  brands: BrandsConfig;
  testimonials: TestimonialsConfig;
  contact: ContactConfig;
  updatedAt: string;
}

export interface SecurityEventEntry {
  id: string;
  timestamp: string;
  type: 'bot_blocked' | 'honeypot_trap' | 'rate_limited' | 'auth_failed' | 'auth_success';
  ip: string;
  path: string;
  detail: string;
}

export interface SecuritySettings {
  blockBadBots: boolean;
  blockEmptyUserAgentOnApi: boolean;
  enableHoneypotRoutes: boolean;
  maxLoginAttempts: number;
  lockoutMinutes: number;
}

export interface SecurityOverviewResponse {
  settings: SecuritySettings;
  envManagedAuth: boolean;
  activeSessions: number;
  blockedCount24h: number;
  recentEvents: SecurityEventEntry[];
}

export interface UploadedMediaRecord {
  filename: string;
  originalFilename?: string;
  objectKey?: string;
  contentType?: string;
  url: string;
  size: number;
  kind: 'image' | 'video' | 'document';
  createdAt: string;
  storage?: 'r2' | 'kv' | 'local';
}
