import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Palette,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ColorRoleOption, ColorsSettings, GuildConfig, GuildResources, Language } from '../types';
import { createDefaultColorsSettings } from '../lib/defaults';
import { t } from '../i18n/translations';

interface ColorsViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
  onGeneratePaletteImage: (items: ColorRoleOption[], title?: string) => Promise<string | null>;
  onSyncColorRoles: (colors: ColorsSettings) => Promise<{ ok?: boolean }>;
  onPublishColors: (colors: ColorsSettings) => Promise<{ ok?: boolean }>;
}

export function ColorsView({
  lang,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
  onGeneratePaletteImage,
  onSyncColorRoles,
  onPublishColors,
}: ColorsViewProps) {
  const [uploading, setUploading] = useState(false);
  const [generatingImg, setGeneratingImg] = useState(false);
  const [syncingRoles, setSyncingRoles] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const colors: ColorsSettings = {
    ...createDefaultColorsSettings(),
    ...(config.colors || {}),
  };

  const updateColors = (patch: Partial<ColorsSettings>) => {
    onChangeConfig({ colors: { ...colors, ...patch } });
  };

  const handleToggleEnabled = async (checked: boolean) => {
    const next = { ...colors, enabled: checked };
    onChangeConfig({ colors: next });
    if (checked) {
      setSyncingRoles(true);
      try {
        await onSyncColorRoles(next);
      } finally {
        setSyncingRoles(false);
      }
    }
  };

  const addColorItem = () => {
    const nextNum = String((colors.items?.length || 0) + 1);
    const nextItem: ColorRoleOption = {
      id: `c_${Date.now()}`,
      number: nextNum,
      label: lang === 'ar' ? `لون ${nextNum}` : `Color ${nextNum}`,
      hex: '#7C3AED',
      roleId: '',
    };
    updateColors({ items: [...(colors.items || []), nextItem] });
  };

  const updateItem = (id: string, patch: Partial<ColorRoleOption>) => {
    const next = (colors.items || []).map((item) => (item.id === id ? { ...item, ...patch } : item));
    updateColors({ items: next });
  };

  const removeItem = (id: string) => {
    updateColors({ items: (colors.items || []).filter((item) => item.id !== id) });
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await onUploadBanner(file);
      if (url) updateColors({ imageUrl: url });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAutoGenerateImage = async () => {
    setGeneratingImg(true);
    try {
      const url = await onGeneratePaletteImage(colors.items || [], colors.title);
      if (url) updateColors({ imageUrl: url });
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleSyncRoles = async () => {
    setSyncingRoles(true);
    try {
      await onSyncColorRoles(colors);
    } finally {
      setSyncingRoles(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishColors({ ...colors, enabled: true });
    } finally {
      setPublishing(false);
    }
  };

  const selectedChannel = resources.textChannels.find((c) => c.id === colors.channelId);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      <div className="xl:col-span-7 space-y-5 min-w-0">
        {/* Step 1 & 2: Enable, Channel & Image */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="border-b border-purple-950/60 pb-4 space-y-1">
            <h2 className="text-base font-semibold text-white">{t(lang, 'colorsTitle')}</h2>
            <p className="text-xs text-slate-400">{t(lang, 'colorsDesc')}</p>
          </div>

          <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'colorsEnableLabel')}</span>
            <input
              type="checkbox"
              checked={colors.enabled}
              onChange={(e) => void handleToggleEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#7C3AED] rounded"
            />
          </label>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'colorsChannelLabel')}</label>
            <select
              value={colors.channelId}
              onChange={(e) => updateColors({ channelId: e.target.value })}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            >
              <option value="">{t(lang, 'selectChannelPlaceholder')}</option>
              {resources.textChannels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  # {ch.name}
                </option>
              ))}
            </select>
          </div>

          {/* Colors Image Upload OR Auto-Generate */}
          <div className="bg-[#08070F] border border-purple-950/80 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-200">
                {lang === 'ar' ? 'صورة الألوان المرقمة' : 'Numbered Color Chart Image'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#12101E] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{uploading ? t(lang, 'uploadingBanner') : t(lang, 'uploadBannerBtn')}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleUploadImage(e)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  disabled={generatingImg}
                  onClick={() => void handleAutoGenerateImage()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#1A1530] border border-purple-700/70 hover:border-[#7C3AED] text-purple-100 rounded-lg transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{generatingImg ? '...' : t(lang, 'colorsGenerateImgBtn')}</span>
                </button>
                {colors.imageUrl && (
                  <button
                    type="button"
                    onClick={() => updateColors({ imageUrl: '' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-lg"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {colors.imageUrl && (
              <div className="rounded-lg overflow-hidden border border-purple-950/70">
                <img src={colors.imageUrl} alt="Colors Chart" className="w-full h-auto max-h-56 object-contain bg-[#0D0B18]" />
              </div>
            )}
          </div>

          <div className="border-t border-purple-950/60 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white py-1.5 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>{lang === 'ar' ? 'تخصيص النص والإطار (اختياري)' : 'Customize Text & Style (Optional)'}</span>
              </span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="pt-3 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">{lang === 'ar' ? 'عنوان الرسالة' : 'Title'}</label>
                    <input
                      type="text"
                      value={colors.title}
                      onChange={(e) => updateColors({ title: e.target.value })}
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">
                      {lang === 'ar' ? 'بداية اسم الرتبة' : 'Role Name Prefix'}
                    </label>
                    <input
                      type="text"
                      value={colors.rolePrefix}
                      onChange={(e) => updateColors({ rolePrefix: e.target.value })}
                      placeholder="Color "
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">{lang === 'ar' ? 'الوصف' : 'Description'}</label>
                    <input
                      type="text"
                      value={colors.description}
                      onChange={(e) => updateColors({ description: e.target.value })}
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">
                      {lang === 'ar' ? 'نص قائمة الخيارات' : 'Dropdown Placeholder'}
                    </label>
                    <input
                      type="text"
                      value={colors.placeholder}
                      onChange={(e) => updateColors({ placeholder: e.target.value })}
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
                  <span className="text-xs font-medium text-slate-200">
                    {lang === 'ar' ? 'وضع الرسالة داخل إطار ملون' : 'Show Inside Colored Box'}
                  </span>
                  <input
                    type="checkbox"
                    checked={colors.useEmbed}
                    onChange={(e) => updateColors({ useEmbed: e.target.checked })}
                    className="w-4 h-4 accent-[#7C3AED] rounded"
                  />
                </label>
              </div>
            )}
          </div>
        </section>

        {/* Color Items List */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-950/60 pb-4">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-white">
                {lang === 'ar' ? 'الألوان والرتب' : 'Color Options'}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingRoles}
                onClick={() => void handleSyncRoles()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#1A1530] border border-purple-800/70 hover:border-[#7C3AED] text-purple-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingRoles ? 'animate-spin' : ''}`} />
                <span>{t(lang, 'colorsSyncRolesBtn')}</span>
              </button>
              <button
                type="button"
                onClick={addColorItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إضافة لون' : 'Add Color'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {(colors.items || []).map((item) => (
              <div
                key={item.id}
                className="bg-[#08070F] border border-purple-950/80 rounded-lg p-3 grid grid-cols-12 gap-2.5 items-center"
              >
                <div className="col-span-3 sm:col-span-2">
                  <input
                    type="text"
                    value={item.number}
                    onChange={(e) => updateItem(item.id, { number: e.target.value })}
                    placeholder="1"
                    className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2 py-1.5 text-xs font-mono text-center text-white"
                  />
                </div>
                <div className="col-span-5 sm:col-span-5">
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => updateItem(item.id, { label: e.target.value })}
                    placeholder={lang === 'ar' ? 'اسم اللون' : 'Color name'}
                    className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>
                <div className="col-span-4 sm:col-span-3 flex items-center gap-1.5">
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(item.hex) ? item.hex : '#7C3AED'}
                    onChange={(e) => updateItem(item.id, { hex: e.target.value.toUpperCase() })}
                    className="w-7 h-7 bg-transparent border-0 cursor-pointer shrink-0"
                  />
                  <span className="text-[11px] font-mono text-slate-400 truncate">{item.hex}</span>
                </div>
                <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                  <span className={`text-[10px] ${item.roleId ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {item.roleId ? (lang === 'ar' ? 'جاهزة' : 'Synced') : lang === 'ar' ? 'تلقائي' : 'Auto'}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="p-1.5 text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex justify-end">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={publishing}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishing ? t(lang, 'publishingPanel') : t(lang, 'colorsPublishBtn')}</span>
            </motion.button>
          </div>
        </section>
      </div>

      {/* Live Discord Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono">
            {selectedChannel ? `#${selectedChannel.name}` : '#colors'}
          </span>
        </div>

        <div className="bg-[#313338] rounded-xl p-3.5 sm:p-4 space-y-3">
          <div className="flex items-start gap-3">
            <img
              src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
              alt="Zyro"
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-white">{t(lang, 'brandName')}</span>
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#5865F2] text-white rounded">APP</span>
              </div>

              <div
                className={
                  colors.useEmbed ? 'bg-[#2B2D31] rounded-md p-3 border-s-4 space-y-2' : 'space-y-2'
                }
                style={colors.useEmbed ? { borderColor: colors.embedColor || '#7C3AED' } : undefined}
              >
                {colors.title && <div className="text-sm font-bold text-white">{colors.title}</div>}
                {colors.description && <p className="text-xs text-[#DBDEE1]">{colors.description}</p>}

                {colors.imageUrl ? (
                  <img
                    src={colors.imageUrl}
                    alt="Colors Palette"
                    className="w-full h-auto rounded-md border border-white/10"
                  />
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 bg-[#0D0B18] p-2.5 rounded-lg border border-white/10">
                    {(colors.items || []).map((item) => (
                      <div key={item.id} className="rounded-md bg-white/5 p-1.5 text-center space-y-1">
                        <div
                          className="h-6 rounded flex items-center justify-center text-[11px] font-bold text-white shadow-inner"
                          style={{ backgroundColor: item.hex }}
                        >
                          <span className="px-1.5 rounded-full bg-black/50 font-mono">{item.number}</span>
                        </div>
                        <div className="text-[10px] text-slate-200 truncate">{item.label}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#1E1F22] border border-white/10 rounded px-3 py-2 text-xs text-slate-300 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span>{colors.placeholder || 'اختر رقم اللون...'}</span>
                  <span className="text-slate-500">▼</span>
                </div>
                <div className="border-t border-white/5 pt-1.5 space-y-1 max-h-40 overflow-y-auto">
                  {(colors.items || []).map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-[11px] text-slate-200 px-1 py-0.5 rounded bg-white/5">
                      <span>
                        <span className="font-mono font-bold text-[#C4B5FD] me-1">{item.number}</span> — {item.label}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full border border-white/20"
                        style={{ backgroundColor: item.hex }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
