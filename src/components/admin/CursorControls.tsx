import type { CursorConfig, CursorStyleOption } from '../../types/portfolio.ts';

interface CursorControlsProps {
  value: CursorConfig;
  onChange: (next: CursorConfig) => void;
}

const CURSOR_STYLES: { id: CursorStyleOption; name: string; description: string }[] = [
  {
    id: 'ring_dot',
    name: 'Ring + Center Dot',
    description: 'Signature crisp ring with solid center dot (matches screenshots)',
  },
  {
    id: 'solid_circle',
    name: 'Minimal Solid Dot',
    description: 'Clean single pointer dot that smoothly blooms on hover',
  },
  {
    id: 'hollow_ring',
    name: 'Hollow Ring',
    description: 'Ultra-thin airy outline ring with subtle magnetic expansion',
  },
  {
    id: 'crosshair',
    name: 'Studio Crosshair',
    description: 'Precision graphic-designer reticle crosshair inside ring',
  },
  {
    id: 'spotlight',
    name: 'Luminous Spotlight',
    description: 'Ambient radial glow aura trailing around the cursor',
  },
  {
    id: 'invert_blend',
    name: 'Difference Invert Disc',
    description: 'High-contrast editorial disc inverting text & imagery beneath',
  },
  {
    id: 'magnetic_trail',
    name: 'Comet Dot Trail',
    description: 'Fluid 5-dot kinetic trail following pointer velocity',
  },
  {
    id: 'diamond',
    name: 'Diamond Frame',
    description: 'Sharp 45° geometric diamond frame with center pip',
  },
];

function CursorPreviewGraphic({
  styleId,
  color,
}: {
  styleId: CursorStyleOption;
  color: string;
}) {
  if (styleId === 'solid_circle') {
    return (
      <span
        className="w-4 h-4 rounded-full inline-block"
        style={{ backgroundColor: color }}
      />
    );
  }
  if (styleId === 'hollow_ring') {
    return (
      <span
        className="w-7 h-7 rounded-full inline-block"
        style={{ border: `1.75px solid ${color}` }}
      />
    );
  }
  if (styleId === 'crosshair') {
    return (
      <span
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center"
        style={{ border: `1.25px solid ${color}` }}
      >
        <span className="absolute w-3 h-[1.5px]" style={{ backgroundColor: color }} />
        <span className="absolute h-3 w-[1.5px]" style={{ backgroundColor: color }} />
      </span>
    );
  }
  if (styleId === 'spotlight') {
    return (
      <span
        className="w-8 h-8 rounded-full inline-block"
        style={{
          background: `radial-gradient(circle, ${color}AA 0%, ${color}22 50%, transparent 75%)`,
        }}
      />
    );
  }
  if (styleId === 'invert_blend') {
    return (
      <span className="w-7 h-7 rounded-full inline-block bg-white border border-zinc-600" />
    );
  }
  if (styleId === 'magnetic_trail') {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="w-1.5 h-1.5 rounded-full opacity-35" style={{ backgroundColor: color }} />
        <span className="w-2 h-2 rounded-full opacity-60" style={{ backgroundColor: color }} />
        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
      </span>
    );
  }
  if (styleId === 'diamond') {
    return (
      <span className="relative inline-flex items-center justify-center w-7 h-7">
        <span
          className="w-5 h-5 rotate-45 inline-block"
          style={{ border: `1.75px solid ${color}` }}
        />
        <span
          className="absolute w-1.5 h-1.5 rounded-full"
          style={{ backgroundColor: color }}
        />
      </span>
    );
  }

  return (
    <span
      className="w-7 h-7 rounded-full inline-flex items-center justify-center"
      style={{ border: `1.75px solid ${color}` }}
    >
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
    </span>
  );
}

export function CursorControls({ value, onChange }: CursorControlsProps) {
  const update = <K extends keyof CursorConfig>(key: K, val: CursorConfig[K]) => {
    onChange({ ...value, [key]: val });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Custom Cursor Pointer Studio</h2>
        <p className="text-xs text-zinc-400 mt-1">
          Choose from 8 custom cursor pointer designs and tune size, color, hover expansion, and glide smoothness for desktop visitors.
        </p>
      </div>

      {/* Master Toggles */}
      <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 flex flex-wrap items-center gap-6">
        <label className="inline-flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={(e) => update('enabled', e.target.checked)}
            className="w-4 h-4 accent-violet-600"
          />
          <span className="text-sm font-medium text-white">
            Enable Custom Cursor on Public Website
          </span>
        </label>

        <label className="inline-flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={value.hideNativeCursor}
            onChange={(e) => update('hideNativeCursor', e.target.checked)}
            className="w-4 h-4 accent-violet-600"
          />
          <span className="text-xs font-medium text-zinc-300">
            Hide Default System Arrow Pointer
          </span>
        </label>
      </div>

      {/* 8 Style Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {CURSOR_STYLES.map((item) => {
          const active = value.style === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => update('style', item.id)}
              className={`p-4 rounded-lg border text-left flex flex-col gap-3 cursor-pointer transition-colors ${
                active
                  ? 'bg-violet-600/15 border-violet-500 text-white'
                  : 'bg-[#0E0E12] border-zinc-800 text-zinc-300 hover:border-zinc-600'
              }`}
            >
              <div className="h-10 flex items-center">
                <CursorPreviewGraphic styleId={item.id} color={value.color} />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">{item.name}</p>
                <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                  {item.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Fine Tuning Controls */}
      <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Cursor Accent Color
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
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Outer Size ({value.size}px)
          </label>
          <input
            type="range"
            min={20}
            max={72}
            value={value.size}
            onChange={(e) => update('size', Number(e.target.value))}
            className="w-full accent-violet-500 mt-2"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Center Dot Size ({value.dotSize}px)
          </label>
          <input
            type="range"
            min={3}
            max={16}
            value={value.dotSize}
            onChange={(e) => update('dotSize', Number(e.target.value))}
            className="w-full accent-violet-500 mt-2"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Hover Scale ({value.hoverScale.toFixed(2)}x)
          </label>
          <input
            type="range"
            min={1.0}
            max={2.4}
            step={0.05}
            value={value.hoverScale}
            onChange={(e) => update('hoverScale', Number(e.target.value))}
            className="w-full accent-violet-500 mt-2"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Follow Speed ({Math.round(value.smoothness * 100)}%)
          </label>
          <input
            type="range"
            min={0.08}
            max={0.45}
            step={0.02}
            value={value.smoothness}
            onChange={(e) => update('smoothness', Number(e.target.value))}
            className="w-full accent-violet-500 mt-2"
          />
        </div>
      </div>
    </div>
  );
}
