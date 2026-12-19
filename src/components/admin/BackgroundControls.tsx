import { useState } from 'react';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import type {
  BackgroundConfig,
  BackgroundMode,
  TexturePreset,
} from '../../types/portfolio.ts';
import { buildBackgroundLayer } from '../../utils/themeStyle.ts';
import { MediaUploadField } from './MediaUploadField.tsx';

interface BackgroundControlsProps {
  title: string;
  description?: string;
  value: BackgroundConfig;
  onChange: (next: BackgroundConfig) => void;
  authToken: string;
  allowInherit?: boolean;
  defaultOpen?: boolean;
}

const MODE_OPTIONS: { id: BackgroundMode; label: string }[] = [
  { id: 'inherit', label: 'Inherit Site' },
  { id: 'color', label: 'Solid Color' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'texture', label: 'Texture' },
  { id: 'image', label: 'Image' },
];

const TEXTURE_PRESETS: { id: TexturePreset; label: string }[] = [
  { id: 'architectural_grid', label: 'Architectural Grid' },
  { id: 'fine_dots', label: 'Fine Dots' },
  { id: 'diagonal_lines', label: 'Diagonal Lines' },
  { id: 'crosshatch', label: 'Crosshatch' },
  { id: 'film_grain', label: 'Subtle Grain' },
  { id: 'custom_upload', label: 'Custom Uploaded Texture' },
];

export function BackgroundControls({
  title,
  description,
  value,
  onChange,
  authToken,
  allowInherit = true,
  defaultOpen = false,
}: BackgroundControlsProps) {
  const [open, setOpen] = useState(defaultOpen);

  const update = <K extends keyof BackgroundConfig>(key: K, val: BackgroundConfig[K]) => {
    onChange({ ...value, [key]: val });
  };

  const modes = allowInherit
    ? MODE_OPTIONS
    : MODE_OPTIONS.filter((m) => m.id !== 'inherit');

  const previewLayer = buildBackgroundLayer(value, value.color || '#070709');

  return (
    <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-900/50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Layers className="w-4 h-4 text-violet-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{title}</p>
            <p className="text-[11px] text-zinc-400 truncate">
              {description ||
                `Current mode: ${
                  value.mode === 'inherit'
                    ? 'Inherits Global Site Background'
                    : value.mode.toUpperCase()
                }`}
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
        <div className="px-5 pb-5 pt-2 border-t border-zinc-800 space-y-5">
          {/* Background Mode Picker */}
          <div className="flex flex-wrap gap-2">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => update('mode', m.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  value.mode === m.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {value.mode !== 'inherit' && (
            <>
              {/* Base Color & Gradient End */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Base Background Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={value.color}
                      onChange={(e) => update('color', e.target.value)}
                      className="w-9 h-9 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={value.color}
                      onChange={(e) => update('color', e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                </div>

                {value.mode === 'gradient' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Gradient End Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={value.gradientTo || '#11101A'}
                          onChange={(e) => update('gradientTo', e.target.value)}
                          className="w-9 h-9 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={value.gradientTo || '#11101A'}
                          onChange={(e) => update('gradientTo', e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Gradient Angle ({value.gradientAngle ?? 180}°)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={value.gradientAngle ?? 180}
                        onChange={(e) => update('gradientAngle', Number(e.target.value))}
                        className="w-full accent-violet-500 mt-2"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Texture Preset Picker */}
              {value.mode === 'texture' && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-zinc-300">
                    Texture Pattern
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {TEXTURE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => update('texturePreset', preset.id)}
                        className={`px-3 py-2 rounded-md text-xs text-left font-medium cursor-pointer transition-colors ${
                          value.texturePreset === preset.id
                            ? 'bg-violet-600/25 border border-violet-500 text-violet-200'
                            : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Image or Custom Texture Upload */}
              {(value.mode === 'image' ||
                (value.mode === 'texture' && value.texturePreset === 'custom_upload')) && (
                <MediaUploadField
                  label={
                    value.mode === 'texture'
                      ? 'Upload Texture Tile Image'
                      : 'Upload Background Image'
                  }
                  value={value.imageUrl}
                  onChange={(url) => update('imageUrl', url)}
                  authToken={authToken}
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  hint="JPG, PNG, WebP, or GIF"
                />
              )}

              {/* Repeat, Size, Position & Attachment */}
              {(value.mode === 'image' || value.mode === 'texture') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Repeat Mode
                    </label>
                    <select
                      value={value.repeat}
                      onChange={(e) =>
                        update('repeat', e.target.value as BackgroundConfig['repeat'])
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                    >
                      <option value="repeat">Repeat (Tile)</option>
                      <option value="no-repeat">No Repeat</option>
                      <option value="repeat-x">Repeat Horizontal</option>
                      <option value="repeat-y">Repeat Vertical</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Sizing
                    </label>
                    <select
                      value={value.size}
                      onChange={(e) =>
                        update('size', e.target.value as BackgroundConfig['size'])
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                    >
                      <option value="cover">Cover (Fill)</option>
                      <option value="contain">Contain</option>
                      <option value="auto">Auto (Original)</option>
                      <option value="custom">Custom Tile Width (px)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Position
                    </label>
                    <select
                      value={value.position}
                      onChange={(e) =>
                        update('position', e.target.value as BackgroundConfig['position'])
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                    >
                      <option value="center">Center</option>
                      <option value="top">Top</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Scroll Behavior
                    </label>
                    <select
                      value={value.attachment}
                      onChange={(e) =>
                        update('attachment', e.target.value as BackgroundConfig['attachment'])
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                    >
                      <option value="scroll">Scroll Normally</option>
                      <option value="fixed">Fixed Parallax</option>
                    </select>
                  </div>

                  {value.size === 'custom' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Custom Tile Size: {value.customSizePx}px
                      </label>
                      <input
                        type="range"
                        min={24}
                        max={800}
                        step={8}
                        value={value.customSizePx}
                        onChange={(e) => update('customSizePx', Number(e.target.value))}
                        className="w-full accent-violet-500"
                      />
                    </div>
                  )}

                  {/* Scrim Overlay for Legibility */}
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Overlay Tint
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={value.overlayColor}
                        onChange={(e) => update('overlayColor', e.target.value)}
                        className="w-8 h-8 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={value.overlayColor}
                        onChange={(e) => update('overlayColor', e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Overlay Opacity ({Math.round((value.overlayOpacity || 0) * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={0.95}
                      step={0.05}
                      value={value.overlayOpacity || 0}
                      onChange={(e) => update('overlayOpacity', Number(e.target.value))}
                      className="w-full accent-violet-500 mt-2"
                    />
                  </div>
                </div>
              )}

              {/* Live Swatch Preview */}
              <div
                className="relative h-20 rounded-md border border-zinc-800 overflow-hidden flex items-center justify-center"
                style={previewLayer.containerStyle}
              >
                {previewLayer.hasOverlay && (
                  <div
                    className="absolute inset-0"
                    style={previewLayer.overlayStyle}
                  />
                )}
                <span className="relative z-10 text-xs font-mono uppercase tracking-widest text-white/80">
                  Background Preview
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
