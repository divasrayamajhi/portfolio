import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import type {
  MediaAssetItem,
  ProjectBlockType,
  ProjectContentBlock,
  WorkProject,
} from '../../types/portfolio.ts';
import { MediaUploadField } from './MediaUploadField.tsx';

interface ProjectEditorProps {
  project: WorkProject;
  authToken: string;
  onChange: (updated: WorkProject) => void;
  onBack: () => void;
}

const BLOCK_PRESETS: { type: ProjectBlockType; label: string; description: string }[] = [
  {
    type: 'hero_banner',
    label: 'Full-Width Showcase',
    description: 'Large 16:9 image or video showcase banner',
  },
  {
    type: 'vertical_reels',
    label: 'Vertical Reels Grid (9:16)',
    description: '3-column vertical videos or poster stills',
  },
  {
    type: 'widescreen_media',
    label: 'Widescreen Cinema (16:9)',
    description: 'Cinematic video reel or aerial still',
  },
  {
    type: 'two_column_media',
    label: '2-Column Media Pair',
    description: 'Side-by-side image or video comparison',
  },
  {
    type: 'narrative_text',
    label: 'Case Study Text Block',
    description: 'Editorial heading and storytelling copy',
  },
  {
    type: 'pdf_document',
    label: 'PDF Document Viewer',
    description: 'Inbuilt PDF reader with expand, new tab & download',
  },
];

export function ProjectEditor({
  project,
  authToken,
  onChange,
  onBack,
}: ProjectEditorProps) {
  const updateField = <K extends keyof WorkProject>(key: K, val: WorkProject[K]) => {
    onChange({ ...project, [key]: val });
  };

  const addBlock = (type: ProjectBlockType) => {
    const newBlock: ProjectContentBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      heading:
        type === 'narrative_text'
          ? 'Creative Approach'
          : type === 'vertical_reels'
            ? 'Vertical Motion Reels'
            : type === 'pdf_document'
              ? 'Project Presentation (PDF)'
              : 'Visual Showcase',
      body: '',
      items:
        type === 'narrative_text'
          ? []
          : [
              {
                id: `item-${Date.now()}`,
                kind: type === 'pdf_document' ? 'pdf' : 'image',
                url: '',
                caption: '',
              },
            ],
    };
    updateField('blocks', [...project.blocks, newBlock]);
  };

  const updateBlock = (blockId: string, updater: (b: ProjectContentBlock) => ProjectContentBlock) => {
    updateField(
      'blocks',
      project.blocks.map((b) => (b.id === blockId ? updater(b) : b))
    );
  };

  const removeBlock = (blockId: string) => {
    updateField(
      'blocks',
      project.blocks.filter((b) => b.id !== blockId)
    );
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= project.blocks.length) return;
    const next = [...project.blocks];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateField('blocks', next);
  };

  const addMediaItem = (blockId: string) => {
    updateBlock(blockId, (b) => ({
      ...b,
      items: [
        ...b.items,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: b.type === 'pdf_document' ? 'pdf' : 'image',
          url: '',
          caption: '',
        },
      ],
    }));
  };

  const updateMediaItem = (
    blockId: string,
    itemId: string,
    patch: Partial<MediaAssetItem>
  ) => {
    updateBlock(blockId, (b) => ({
      ...b,
      items: b.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    }));
  };

  const removeMediaItem = (blockId: string, itemId: string) => {
    updateBlock(blockId, (b) => ({
      ...b,
      items: b.items.filter((item) => item.id !== itemId),
    }));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:border-zinc-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Projects</span>
          </button>
          <div>
            <h2 className="text-lg font-bold text-white">{project.title || 'Untitled Project'}</h2>
            <p className="text-xs text-zinc-400">
              Edit card cover, showcase header, and uploaded images, videos, or PDF documents inside this Selected Work
            </p>
          </div>
        </div>
      </div>

      {/* Card & Metadata Settings */}
      <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
        <h3 className="text-sm font-semibold text-white">1. Card Details & Cover</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Project Title</label>
            <input
              type="text"
              value={project.title}
              onChange={(e) => updateField('title', e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">URL Slug</label>
            <input
              type="text"
              value={project.slug}
              onChange={(e) =>
                updateField(
                  'slug',
                  e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-')
                )
              }
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 font-mono focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Category Kicker</label>
            <input
              type="text"
              value={project.category}
              onChange={(e) => updateField('category', e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Explore Link Label</label>
            <input
              type="text"
              value={project.exploreLabel}
              onChange={(e) => updateField('exploreLabel', e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Client</label>
            <input
              type="text"
              value={project.client}
              onChange={(e) => updateField('client', e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Year</label>
              <input
                type="text"
                value={project.year}
                onChange={(e) => updateField('year', e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Role</label>
              <input
                type="text"
                value={project.role}
                onChange={(e) => updateField('role', e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Card Short Description
          </label>
          <textarea
            rows={2}
            value={project.shortDescription}
            onChange={(e) => updateField('shortDescription', e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Cover Style Toggle */}
        <div className="pt-3 border-t border-zinc-800 space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-300">Cover Style:</span>
            <div className="inline-flex p-0.5 rounded-md bg-zinc-950 border border-zinc-800">
              {(['image', 'brand_card'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateField('coverMode', mode)}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                    project.coverMode === mode
                      ? 'bg-violet-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {mode === 'image' ? 'Uploaded Image' : 'Brand Color Tile'}
                </button>
              ))}
            </div>
          </div>

          {project.coverMode === 'image' ? (
            <MediaUploadField
              label="Cover Thumbnail Image"
              value={project.coverImageUrl}
              onChange={(url) => updateField('coverImageUrl', url)}
              authToken={authToken}
              accept="image/jpeg,image/png,image/webp,image/gif"
              hint="Square 1:1 recommended"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tile Background</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={project.coverBgColor}
                    onChange={(e) => updateField('coverBgColor', e.target.value)}
                    className="w-9 h-9 rounded bg-transparent border border-zinc-700 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={project.coverBgColor}
                    onChange={(e) => updateField('coverBgColor', e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tile Text Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={project.coverTextColor}
                    onChange={(e) => updateField('coverTextColor', e.target.value)}
                    className="w-9 h-9 rounded bg-transparent border border-zinc-700 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={project.coverTextColor}
                    onChange={(e) => updateField('coverTextColor', e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Center Wordmark</label>
                <input
                  type="text"
                  value={project.coverWordmark}
                  onChange={(e) => updateField('coverWordmark', e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Submark (optional)</label>
                <input
                  type="text"
                  value={project.coverSubmark || ''}
                  onChange={(e) => updateField('coverSubmark', e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Showcase Header & Optional Caution Banner */}
      <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
        <h3 className="text-sm font-semibold text-white">2. Project Showcase Header & Notice Banner</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Showcase Big Headline
            </label>
            <input
              type="text"
              value={project.detailHeadline}
              onChange={(e) => updateField('detailHeadline', e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="flex items-end">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none py-2">
              <input
                type="checkbox"
                checked={project.showNoticeBanner}
                onChange={(e) => updateField('showNoticeBanner', e.target.checked)}
                className="w-4 h-4 accent-violet-600 rounded"
              />
              <span className="text-xs font-medium text-zinc-200">
                Show High-Resolution Media Notice Banner at Top
              </span>
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Showcase Intro Description
          </label>
          <textarea
            rows={3}
            value={project.detailIntro}
            onChange={(e) => updateField('detailIntro', e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
          />
        </div>

        {project.showNoticeBanner && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-md bg-zinc-950 border border-zinc-800">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Notice Title</label>
              <input
                type="text"
                value={project.noticeTitle}
                onChange={(e) => updateField('noticeTitle', e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={project.noticeColor}
                  onChange={(e) => updateField('noticeColor', e.target.value)}
                  className="w-8 h-8 rounded bg-transparent border border-zinc-700 cursor-pointer"
                />
                <input
                  type="text"
                  value={project.noticeColor}
                  onChange={(e) => updateField('noticeColor', e.target.value)}
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Notice Message</label>
              <textarea
                rows={2}
                value={project.noticeText}
                onChange={(e) => updateField('noticeText', e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Modular Inner Content & Media Blocks */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              3. Inner Project Media & Content Blocks ({project.blocks.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Upload photos, vertical 9:16 reels, widescreen 16:9 videos, PDF documents, or narrative sections inside this work
            </p>
          </div>
        </div>

        {/* Add Block Toolbar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {BLOCK_PRESETS.map((preset) => (
            <button
              key={preset.type}
              type="button"
              onClick={() => addBlock(preset.type)}
              className="flex flex-col items-start gap-1 p-3 rounded-md border border-zinc-800 bg-[#0E0E12] hover:border-violet-500/60 hover:bg-zinc-900 text-left cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                <Plus className="w-3.5 h-3.5" />
                {preset.label}
              </span>
              <span className="text-[11px] text-zinc-500 leading-snug">{preset.description}</span>
            </button>
          ))}
        </div>

        {/* Blocks List */}
        <div className="space-y-5">
          {project.blocks.map((block, bIdx) => (
            <div
              key={block.id}
              className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                <div className="flex items-center gap-2 text-xs font-semibold text-violet-300 uppercase tracking-wider">
                  {block.type === 'narrative_text' ? (
                    <Type className="w-4 h-4" />
                  ) : block.type === 'pdf_document' ? (
                    <FileText className="w-4 h-4" />
                  ) : block.type === 'vertical_reels' ? (
                    <Film className="w-4 h-4" />
                  ) : block.type === 'two_column_media' ? (
                    <LayoutGrid className="w-4 h-4" />
                  ) : (
                    <ImageIcon className="w-4 h-4" />
                  )}
                  <span>
                    Block {bIdx + 1}: {block.type.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveBlock(bIdx, -1)}
                    disabled={bIdx === 0}
                    aria-label="Move block up"
                    className="p-1.5 rounded border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBlock(bIdx, 1)}
                    disabled={bIdx === project.blocks.length - 1}
                    aria-label="Move block down"
                    className="p-1.5 rounded border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(block.id)}
                    aria-label="Remove block"
                    className="p-1.5 rounded border border-zinc-800 text-zinc-400 hover:text-red-400 hover:border-red-500/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Block Heading (optional)
                  </label>
                  <input
                    type="text"
                    value={block.heading || ''}
                    onChange={(e) =>
                      updateBlock(block.id, (b) => ({ ...b, heading: e.target.value }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    {block.type === 'narrative_text' ? 'Narrative Body' : 'Block Subtitle (optional)'}
                  </label>
                  <textarea
                    rows={block.type === 'narrative_text' ? 4 : 2}
                    value={block.body || ''}
                    onChange={(e) =>
                      updateBlock(block.id, (b) => ({ ...b, body: e.target.value }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {block.type !== 'narrative_text' && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-300">
                      Media Items ({block.items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => addMediaItem(block.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Media Item
                    </button>
                  </div>

                  <div className="space-y-3">
                    {block.items.map((item, itemIdx) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-md bg-zinc-950 border border-zinc-800 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-zinc-500">
                              #{itemIdx + 1}
                            </span>
                            <div className="inline-flex p-0.5 rounded bg-zinc-900 border border-zinc-800">
                              {(['image', 'video', 'pdf'] as const).map((k) => (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() =>
                                    updateMediaItem(block.id, item.id, { kind: k })
                                  }
                                  className={`px-2.5 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                                    item.kind === k
                                      ? 'bg-violet-600 text-white'
                                      : 'text-zinc-400 hover:text-white'
                                  }`}
                                >
                                  {k === 'image'
                                    ? 'Image'
                                    : k === 'video'
                                      ? 'Video (MP4/WebM)'
                                      : 'PDF Document'}
                                </button>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeMediaItem(block.id, item.id)}
                            className="text-xs text-zinc-500 hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>

                        <MediaUploadField
                          label={
                            item.kind === 'pdf'
                              ? 'PDF File / URL'
                              : item.kind === 'video'
                                ? 'Video File / URL'
                                : 'Image File / URL'
                          }
                          value={item.url}
                          onChange={(url, detected) => {
                            const patch: Partial<MediaAssetItem> = { url };
                            const cleanUrl = url.split(/[?#]/)[0].toLowerCase();
                            if (detected === 'document' || cleanUrl.endsWith('.pdf')) {
                              patch.kind = 'pdf';
                            } else if (detected === 'video') {
                              patch.kind = 'video';
                            } else if (detected === 'image') {
                              patch.kind = 'image';
                            }
                            updateMediaItem(block.id, item.id, patch);
                          }}
                          authToken={authToken}
                          accept={
                            item.kind === 'pdf'
                              ? 'application/pdf,.pdf'
                              : item.kind === 'video'
                                ? 'video/mp4,video/webm'
                                : 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf,.pdf'
                          }
                          previewKind={item.kind === 'pdf' ? 'document' : item.kind}
                          hint={
                            item.kind === 'pdf'
                              ? 'Upload a PDF to display in the inbuilt showcase PDF reader'
                              : 'Supports JPG, PNG, WebP, GIF, MP4, WebM, PDF'
                          }
                        />

                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1">
                            Caption (optional)
                          </label>
                          <input
                            type="text"
                            value={item.caption || ''}
                            onChange={(e) =>
                              updateMediaItem(block.id, item.id, { caption: e.target.value })
                            }
                            placeholder="Describe this visual or reel..."
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-md px-3 py-1.5 text-xs text-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
