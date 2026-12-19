import type { CSSProperties } from 'react';
import type {
  BackgroundConfig,
  FontFamilyOption,
  TexturePreset,
  ThemeConfig,
} from '../types/portfolio.ts';

export const FONT_STACKS: Record<FontFamilyOption, string> = {
  Syncopate: "'Syncopate', 'Syne', sans-serif",
  Anton: "'Anton', sans-serif",
  Syne: "'Syne', sans-serif",
  Oswald: "'Oswald', sans-serif",
  'Playfair Display': "'Playfair Display', Georgia, serif",
  'Plus Jakarta Sans': "'Plus Jakarta Sans', sans-serif",
  'JetBrains Mono': "'JetBrains Mono', monospace",
};

export function getFontStack(font: FontFamilyOption | undefined): string {
  if (!font) return FONT_STACKS['Plus Jakarta Sans'];
  return FONT_STACKS[font] || FONT_STACKS['Plus Jakarta Sans'];
}

export function buildThemeCssVars(theme: ThemeConfig): CSSProperties {
  return {
    '--bg': theme.backgroundColor,
    '--surface': theme.surfaceColor,
    '--surface-hover': theme.surfaceHoverColor,
    '--border': theme.borderColor,
    '--btn-bg': theme.buttonBgColor,
    '--btn-hover': theme.buttonHoverColor,
    '--btn-text': theme.buttonTextColor,
    '--accent': theme.accentColor,
    '--text-primary': theme.textPrimaryColor,
    '--text-secondary': theme.textSecondaryColor,
    '--halo-start': theme.haloColorStart,
    '--halo-mid': theme.haloColorMid,
    '--halo-end': theme.haloColorEnd,
    '--font-display': getFontStack(theme.displayFont),
    '--font-body': getFontStack(theme.bodyFont),
  } as CSSProperties;
}

export function getSafeHref(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '#';
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return trimmed;
    }
  } catch {
    return '#';
  }
  return '#';
}

function getTexturePresetBackground(preset: TexturePreset): {
  image: string;
  defaultSize: string;
} {
  switch (preset) {
    case 'architectural_grid':
      return {
        image:
          'linear-gradient(to right, rgba(255,255,255,0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.022) 1px, transparent 1px)',
        defaultSize: '180px 180px',
      };
    case 'fine_dots':
      return {
        image: 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
        defaultSize: '26px 26px',
      };
    case 'diagonal_lines':
      return {
        image:
          'repeating-linear-gradient(-45deg, rgba(255,255,255,0.045) 0, rgba(255,255,255,0.045) 1px, transparent 1px, transparent 14px)',
        defaultSize: 'auto',
      };
    case 'crosshatch':
      return {
        image:
          'linear-gradient(45deg, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(-45deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
        defaultSize: '28px 28px',
      };
    case 'film_grain':
      return {
        image:
          'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 0), radial-gradient(rgba(139,116,255,0.05) 1px, transparent 0)',
        defaultSize: '18px 18px',
      };
    default:
      return {
        image: 'none',
        defaultSize: 'auto',
      };
  }
}

export function buildBackgroundLayer(
  bg: BackgroundConfig | undefined,
  fallbackColor: string
): {
  containerStyle: CSSProperties;
  hasOverlay: boolean;
  overlayStyle: CSSProperties;
} {
  if (!bg || bg.mode === 'inherit') {
    return {
      containerStyle: {},
      hasOverlay: false,
      overlayStyle: {},
    };
  }

  const baseColor = bg.color || fallbackColor;

  if (bg.mode === 'color') {
    return {
      containerStyle: { backgroundColor: baseColor },
      hasOverlay: false,
      overlayStyle: {},
    };
  }

  if (bg.mode === 'gradient') {
    const angle = Number.isFinite(bg.gradientAngle) ? bg.gradientAngle : 180;
    const toColor = bg.gradientTo || '#141224';
    return {
      containerStyle: {
        backgroundColor: baseColor,
        backgroundImage: `linear-gradient(${angle}deg, ${baseColor}, ${toColor})`,
      },
      hasOverlay: false,
      overlayStyle: {},
    };
  }

  const resolvedSize =
    bg.size === 'custom'
      ? `${Math.max(24, bg.customSizePx || 240)}px`
      : bg.size;

  const hasOverlay = (bg.overlayOpacity || 0) > 0;
  const overlayStyle: CSSProperties = hasOverlay
    ? {
        backgroundColor: bg.overlayColor || '#070709',
        opacity: Math.min(0.95, Math.max(0, bg.overlayOpacity || 0)),
      }
    : {};

  if (bg.mode === 'image') {
    const safeUrl = bg.imageUrl ? getSafeHref(bg.imageUrl) : '';
    return {
      containerStyle: {
        backgroundColor: baseColor,
        backgroundImage: safeUrl && safeUrl !== '#' ? `url("${safeUrl}")` : undefined,
        backgroundRepeat: bg.repeat || 'no-repeat',
        backgroundSize: resolvedSize || 'cover',
        backgroundPosition: bg.position || 'center',
        backgroundAttachment: bg.attachment || 'scroll',
      },
      hasOverlay,
      overlayStyle,
    };
  }

  // Texture mode: either custom uploaded texture tile or built-in preset
  if (bg.texturePreset === 'custom_upload' && bg.imageUrl) {
    const safeUrl = getSafeHref(bg.imageUrl);
    return {
      containerStyle: {
        backgroundColor: baseColor,
        backgroundImage: safeUrl !== '#' ? `url("${safeUrl}")` : undefined,
        backgroundRepeat: bg.repeat || 'repeat',
        backgroundSize:
          bg.size === 'custom'
            ? `${Math.max(24, bg.customSizePx || 240)}px`
            : bg.size === 'auto'
              ? 'auto'
              : bg.size,
        backgroundPosition: bg.position || 'center',
        backgroundAttachment: bg.attachment || 'scroll',
      },
      hasOverlay,
      overlayStyle,
    };
  }

  const preset = getTexturePresetBackground(bg.texturePreset || 'architectural_grid');
  return {
    containerStyle: {
      backgroundColor: baseColor,
      backgroundImage: preset.image,
      backgroundRepeat: bg.repeat || 'repeat',
      backgroundSize:
        bg.size === 'custom'
          ? `${Math.max(24, bg.customSizePx || 160)}px ${Math.max(24, bg.customSizePx || 160)}px`
          : preset.defaultSize,
      backgroundPosition: bg.position || 'center',
      backgroundAttachment: bg.attachment || 'scroll',
    },
    hasOverlay,
    overlayStyle,
  };
}
