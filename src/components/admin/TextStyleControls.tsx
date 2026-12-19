import { useState } from 'react';
import { ChevronDown, ChevronUp, Type } from 'lucide-react';
import type {
  FontFamilyOption,
  TextHoverEffect,
  TextRenderMode,
  TextStyleConfig,
} from '../../types/portfolio.ts';
import { KineticText } from '../public/KineticText.tsx';
import { MediaUploadField } from './MediaUploadField.tsx';

interface TextStyleControlsProps {
  title: string;
  sampleText: string;
  sampleLines?: string[];
  value: TextStyleConfig;
  onChange: (next: TextStyleConfig) => void;
  authToken: string;
  defaultOpen?: boolean;
  allowInteractive?: boolean;
}

const FONT_OPTIONS: { id: FontFamilyOption; label: string }[] = [
  { id: 'Syne', label: 'Syne (Signature Bouncy Display)' },
  { id: 'Syncopate', label: 'Syncopate (Wide Geometric)' },
  { id: 'Anton', label: 'Anton (Tall Condensed Display)' },
  { id: 'Oswald', label: 'Oswald (Clean Condensed)' },
  { id: 'Playfair Display', label: 'Playfair Display (Editorial Serif)' },
  { id: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Modern Sans)' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono (Technical Mono)' },
];

export function TextStyleControls({
  title,
  sampleText,
  sampleLines,
  value,
  onChange,
  authToken,
  defaultOpen = false,
  allowInteractive = false,
}: TextStyleControlsProps) {
  const [open, setOpen] = useState(defaultOpen);

  const update = <K extends keyof TextStyleConfig>(key: K, val: TextStyleConfig[K]) => {
    onChange({ ...value, [key]: val });
  };

  const previewLines =
    sampleLines && sampleLines.length > 0 ? sampleLines : [sampleText || 'DIVAS RAYAMAJHI'];

  return (
    <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-900/50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Type className="w-4 h-4 text-violet-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{title}</p>
            <p className="text-[11px] text-zinc-400 truncate">
              Font: {value.fontFamily} · Spacing: {value.letterSpacing.toFixed(2)}em
              {allowInteractive
                ? ` · Wave: ${value.idleWave ? value.waveIntensity : 'Off'}`
                : ' · Static'}
              {' · '}Mode: {value.textMode.replace('_', ' ')}
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-3 border-t border-zinc-800 space-y-5">
          {/* Live Typography Preview Box */}
          <div className="p-6 rounded-md bg-zinc-950 border border-zinc-800 flex flex-col items-center justify-center min-h-[124px] overflow-hidden">
            <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-500 mb-3">
              {allowInteractive
                ? 'Hover letters below to preview bouncy interaction & 5s idle wave'
                : 'Typography & spacing live preview'}
            </p>
            <KineticText
              as="p"
              interactive={allowInteractive}
              lines={previewLines}
              styleConfig={value}
              baseColor="#FFFFFF"
              baseFontSize={allowInteractive ? '32px' : '1.5rem'}
              mobileFontSize="24px"
              align="center"
              className={allowInteractive ? '' : 'font-bold uppercase'}
              imageMaxHeightClass="max-h-14"
            />
          </div>

          {/* Font & Text Render Mode */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Font Family
              </label>
              <select
                value={value.fontFamily}
                onChange={(e) => update('fontFamily', e.target.value as FontFamilyOption)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Text / Image Display Mode
              </label>
              <select
                value={value.textMode}
                onChange={(e) => update('textMode', e.target.value as TextRenderMode)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
              >
                <option value="text">
                  {allowInteractive ? 'Standard Interactive Text' : 'Standard Styled Text'}
                </option>
                <option value="image_fill">Fill Text With Uploaded Image / Texture</option>
                <option value="image_replace">Replace Text With Uploaded Image / Logo</option>
              </select>
            </div>
          </div>

          {/* Upload Image for Text Fill / Replacement */}
          {value.textMode !== 'text' && (
            <MediaUploadField
              label={
                value.textMode === 'image_fill'
                  ? 'Upload Image / Texture to Fill Letters'
                  : 'Upload Custom Wordmark / Graphic Image'
              }
              value={value.imageUrl}
              onChange={(url) => update('imageUrl', url)}
              authToken={authToken}
              accept="image/jpeg,image/png,image/webp,image/gif"
              hint="PNG with transparent background works best for logo replacement"
            />
          )}

          {/* Spacing & Scale Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Letter Spacing ({value.letterSpacing.toFixed(2)}em)
              </label>
              <input
                type="range"
                min={-0.06}
                max={0.45}
                step={0.01}
                value={value.letterSpacing}
                onChange={(e) => update('letterSpacing', Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Word Spacing ({value.wordSpacing.toFixed(2)}em)
              </label>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.02}
                value={value.wordSpacing}
                onChange={(e) => update('wordSpacing', Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Line Height ({value.lineHeight.toFixed(2)})
              </label>
              <input
                type="range"
                min={0.85}
                max={2.2}
                step={0.05}
                value={value.lineHeight}
                onChange={(e) => update('lineHeight', Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Text Size Scale ({Math.round(value.fontSizeScale * 100)}%)
              </label>
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.05}
                value={value.fontSizeScale}
                onChange={(e) => update('fontSizeScale', Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>
          </div>

          {/* Hover Interaction & Idle Wave Controls (Main Name Only) */}
          {allowInteractive && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-zinc-800">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Cursor Hover Effect
                </label>
                <select
                  value={value.hoverEffect}
                  onChange={(e) => update('hoverEffect', e.target.value as TextHoverEffect)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                >
                  <option value="pop_color">Bouncy Pop & Highlight (Signature)</option>
                  <option value="lift_tilt">Lift & Playful Tilt</option>
                  <option value="magnetic_stretch">Vertical Kinetic Stretch</option>
                  <option value="none">None (Static)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Hover / Wave Accent Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={value.hoverColor}
                    onChange={(e) => update('hoverColor', e.target.value)}
                    className="w-8 h-8 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={value.hoverColor}
                    onChange={(e) => update('hoverColor', e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div className="flex items-end">
                <label className="inline-flex items-center gap-2.5 cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={value.idleWave}
                    onChange={(e) => update('idleWave', e.target.checked)}
                    className="w-4 h-4 accent-violet-600"
                  />
                  <span className="text-xs font-medium text-zinc-200">
                    5s Idle Wave Ripple When Not Hovered
                  </span>
                </label>
              </div>

              {value.idleWave && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Wave Intensity
                  </label>
                  <select
                    value={value.waveIntensity}
                    onChange={(e) =>
                      update(
                        'waveIntensity',
                        e.target.value as TextStyleConfig['waveIntensity']
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                  >
                    <option value="subtle">Subtle Wave (-5px)</option>
                    <option value="medium">Signature Wave (-8px)</option>
                    <option value="vivid">Vivid Wave (-13px)</option>
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
