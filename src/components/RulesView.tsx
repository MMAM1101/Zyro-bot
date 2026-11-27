import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ImagePlus, Plus, ScrollText, Send, SmilePlus, Trash2, X } from 'lucide-react';
import type {
  DiscordEmojiItem,
  GuildConfig,
  GuildResources,
  Language,
  RulesPanelItem,
  RulesPanelSettings,
} from '../types';
import { createDefaultRulesPanelSettings } from '../lib/defaults';
import { t } from '../i18n/translations';

interface RulesViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
  onPublishRules: () => Promise<void>;
}

type EmojiInsertTarget =
  | { field: 'title' }
  | { field: 'description' }
  | { field: 'footerText' }
  | { field: 'itemEmoji'; itemId: string }
  | { field: 'itemTitle'; itemId: string }
  | { field: 'itemDescription'; itemId: string };

export function RulesView({
  lang,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
  onPublishRules,
}: RulesViewProps) {
  const isAr = lang === 'ar';
  const [publishing, setPublishing] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [activeTarget, setActiveTarget] = useState<EmojiInsertTarget>({ field: 'description' });
  const [emojiSearch, setEmojiSearch] = useState('');

  const rules: RulesPanelSettings = {
    ...createDefaultRulesPanelSettings(),
    ...(config.rulesPanel || {}),
  };

  const serverEmojis: DiscordEmojiItem[] = resources.emojis || [];
  const filteredEmojis = emojiSearch.trim()
    ? serverEmojis.filter((e) => e.name.toLowerCase().includes(emojiSearch.trim().toLowerCase()))
    : serverEmojis;

  const updateRules = (patch: Partial<RulesPanelSettings>) => {
    onChangeConfig({ rulesPanel: { ...rules, ...patch } });
  };

  const updateItem = (itemId: string, patch: Partial<RulesPanelItem>) => {
    updateRules({
      items: rules.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    });
  };

  const addItem = () => {
    if (rules.items.length >= 25) return;
    const next: RulesPanelItem = {
      id: `rule_${Date.now()}`,
      emoji: '📌',
      title: isAr ? `قانون رقم ${rules.items.length + 1}` : `Rule #${rules.items.length + 1}`,
      description: isAr ? 'اكتب تفاصيل القانون هنا...' : 'Write rule details here...',
    };
    updateRules({ items: [...rules.items, next] });
  };

  const removeItem = (itemId: string) => {
    updateRules({ items: rules.items.filter((item) => item.id !== itemId) });
  };

  const insertEmojiTag = (emoji: DiscordEmojiItem) => {
    const tag = emoji.tag;
    if (activeTarget.field === 'title') {
      updateRules({ title: `${rules.title} ${tag}`.trimStart() });
    } else if (activeTarget.field === 'description') {
      updateRules({ description: `${rules.description}${rules.description ? ' ' : ''}${tag}` });
    } else if (activeTarget.field === 'footerText') {
      updateRules({ footerText: `${rules.footerText} ${tag}`.trimStart() });
    } else if (activeTarget.field === 'itemEmoji') {
      updateItem(activeTarget.itemId, { emoji: tag });
    } else if (activeTarget.field === 'itemTitle') {
      const target = rules.items.find((i) => i.id === activeTarget.itemId);
      if (target) updateItem(target.id, { title: `${target.title} ${tag}`.trimStart() });
    } else if (activeTarget.field === 'itemDescription') {
      const target = rules.items.find((i) => i.id === activeTarget.itemId);
      if (target) {
        updateItem(target.id, {
          description: `${target.description}${target.description ? ' ' : ''}${tag}`,
        });
      }
    }
  };

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'banner' | 'thumb'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (kind === 'banner') setUploadingBanner(true);
    else setUploadingThumb(true);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        if (kind === 'banner') updateRules({ imageUrl: url });
        else updateRules({ thumbnailUrl: url });
      }
    } finally {
      if (kind === 'banner') setUploadingBanner(false);
      else setUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishRules();
    } finally {
      setPublishing(false);
    }
  };

  // Render Discord custom emojis <:name:id> or <a:name:id> inside preview
  const renderDiscordRichText = (raw: string) => {
    if (!raw) return null;
    const parts = raw.split(/(<a?:[a-zA-Z0-9_]{2,32}:\d{15,22}>)/g);
    return parts.map((part, idx) => {
      const match = /^<(a?):([a-zA-Z0-9_]{2,32}):(\d{15,22})>$/.exec(part);
      if (!match) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
      const animated = match[1] === 'a';
      const name = match[2];
      const id = match[3];
      const ext = animated ? 'gif' : 'png';
      return (
        <img
          key={idx}
          src={`https://cdn.discordapp.com/emojis/${id}.${ext}?size=48&quality=lossless`}
          alt={name}
          title={`:${name}:`}
          referrerPolicy="no-referrer"
          className="inline-block w-4 h-4 align-text-bottom mx-0.5"
        />
      );
    });
  };

  const selectedChannel = resources.textChannels.find((c) => c.id === rules.channelId);
  const mentionRole = resources.roles.find((r) => r.id === rules.mentionRoleId);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      {/* Left: Builder */}
      <div className="xl:col-span-7 space-y-5 min-w-0">
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-950/60 pb-4">
            <div className="flex items-center gap-2.5">
              <ScrollText className="w-5 h-5 text-[#A78BFA]" />
              <div>
                <h2 className="text-base font-bold text-white">
                  {isAr ? 'لوحة القوانين في إمبيد (Rules Embed)' : 'Server Rules Embed Studio'}
                </h2>
                <p className="text-xs text-slate-400">
                  {isAr
                    ? 'صمم قوانين السيرفر بالإمبيد، أضف الصور وإيموجيات السيرفر المخصصة، وانشرها فوراً.'
                    : 'Design rules in an embed with images and custom server emojis, then publish directly to Discord.'}
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={publishing || !rules.channelId}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-md shadow-[#7C3AED]/25"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {publishing
                  ? isAr
                    ? 'جاري النشر...'
                    : 'Publishing...'
                  : isAr
                    ? 'نشر القوانين في الديسكورد'
                    : 'Publish Rules'}
              </span>
            </motion.button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                {isAr ? 'روم إرسال القوانين' : 'Target Rules Channel'}
              </label>
              <select
                value={rules.channelId}
                onChange={(e) => updateRules({ channelId: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="">{t(lang, 'selectChannelPlaceholder')}</option>
                {resources.textChannels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    # {ch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                {isAr ? 'منشن رتبة مع القوانين (اختياري)' : 'Mention Role Above Embed (Optional)'}
              </label>
              <select
                value={rules.mentionRoleId}
                onChange={(e) => updateRules({ mentionRoleId: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="">{isAr ? 'بدون منشن' : 'No mention'}</option>
                <option value="everyone">@everyone</option>
                <option value="here">@here</option>
                {resources.roles
                  .filter((r) => !r.managed)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      @{r.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-8 space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                {isAr ? 'عنوان الإمبيد' : 'Embed Title'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={rules.title}
                onFocus={() => setActiveTarget({ field: 'title' })}
                onChange={(e) => updateRules({ title: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="sm:col-span-4 space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                {isAr ? 'لون الإمبيد' : 'Embed Color'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={rules.color || '#7C3AED'}
                  onChange={(e) => updateRules({ color: e.target.value })}
                  className="w-10 h-10 rounded-lg bg-[#08070F] border border-purple-950/80 cursor-pointer p-1"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={rules.color || '#7C3AED'}
                  onChange={(e) => updateRules({ color: e.target.value })}
                  className="flex-1 min-w-0 bg-[#08070F] border border-purple-950/80 rounded-lg px-2.5 py-2.5 text-xs font-mono text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'المقدمة / وصف القوانين' : 'Introduction / Description'}
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={rules.description}
              onFocus={() => setActiveTarget({ field: 'description' })}
              onChange={(e) => updateRules({ description: e.target.value })}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'نص التذييل (Footer)' : 'Embed Footer Text'}
            </label>
            <input
              type="text"
              maxLength={300}
              value={rules.footerText}
              onFocus={() => setActiveTarget({ field: 'footerText' })}
              onChange={(e) => updateRules({ footerText: e.target.value })}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          {/* Images: Banner & Thumbnail */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-purple-950/50">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-300">
                  {isAr ? 'بنر القوانين الكبير (Banner)' : 'Large Banner Image'}
                </label>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-md cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{uploadingBanner ? '...' : isAr ? 'رفع بنر' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleUploadAsset(e, 'banner')}
                      className="hidden"
                    />
                  </label>
                  {rules.imageUrl && (
                    <button
                      type="button"
                      onClick={() => updateRules({ imageUrl: '' })}
                      className="p-1.5 text-red-400 hover:bg-red-950/30 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {rules.imageUrl && (
                <img
                  src={rules.imageUrl}
                  alt="Rules Banner"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-28 object-cover rounded-lg border border-purple-950/80"
                />
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-300">
                  {isAr ? 'صورة مصغرة جانبية (Thumbnail)' : 'Side Thumbnail Icon'}
                </label>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-md cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{uploadingThumb ? '...' : isAr ? 'رفع صورة' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleUploadAsset(e, 'thumb')}
                      className="hidden"
                    />
                  </label>
                  {rules.thumbnailUrl && (
                    <button
                      type="button"
                      onClick={() => updateRules({ thumbnailUrl: '' })}
                      className="p-1.5 text-red-400 hover:bg-red-950/30 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {rules.thumbnailUrl && (
                <img
                  src={rules.thumbnailUrl}
                  alt="Rules Thumbnail"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-cover rounded-lg border border-purple-950/80"
                />
              )}
            </div>
          </div>
        </section>

        {/* Custom Server Emojis Picker */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SmilePlus className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-white">
                {isAr ? 'إيموجيات السيرفر المخصصة' : 'Custom Server Emojis'}
              </h3>
            </div>
            {serverEmojis.length > 0 && (
              <input
                type="text"
                value={emojiSearch}
                onChange={(e) => setEmojiSearch(e.target.value)}
                placeholder={isAr ? 'ابحث باسم الإيموجي...' : 'Search emoji...'}
                className="bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-[#7C3AED] w-44"
              />
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            {isAr
              ? 'اضغط على أي حقل نص أو إيموجي بالأسفل أو الأعلى ثم اضغط على إيموجي السيرفر لإدراجه مباشرة.'
              : 'Click any text or emoji input, then click a server emoji below to insert it.'}
          </p>
          {filteredEmojis.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-500 border border-dashed border-purple-950/70 rounded-lg">
              {isAr
                ? 'لا توجد إيموجيات مخصصة متاحة في السيرفر حالياً.'
                : 'No custom emojis found in this server.'}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 bg-[#08070F] border border-purple-950/70 rounded-lg">
              {filteredEmojis.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => insertEmojiTag(em)}
                  title={`:${em.name}:`}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#12101E] hover:bg-purple-950/70 border border-purple-950/80 hover:border-[#7C3AED] transition-colors"
                >
                  <img
                    src={em.url}
                    alt={em.name}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 object-contain"
                  />
                  <span className="text-[10px] font-mono text-slate-300">:{em.name}:</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Rule Items Builder */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
            <h3 className="text-sm font-semibold text-white">
              {isAr ? 'بنود القوانين داخل الإمبيد' : 'Rules List Items'}
            </h3>
            <button
              type="button"
              onClick={addItem}
              disabled={rules.items.length >= 25}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{isAr ? 'إضافة قانون' : 'Add Rule'}</span>
            </button>
          </div>

          <div className="space-y-3">
            {rules.items.map((item, idx) => (
              <div
                key={item.id}
                className="bg-[#08070F] border border-purple-950/80 rounded-xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-500 w-5 text-center shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    dir="ltr"
                    value={item.emoji}
                    onFocus={() => setActiveTarget({ field: 'itemEmoji', itemId: item.id })}
                    onChange={(e) => updateItem(item.id, { emoji: e.target.value })}
                    placeholder="🛡️"
                    className="w-24 bg-[#12101E] border border-purple-950/80 rounded-md px-2 py-1.5 text-xs font-mono text-center text-slate-100 outline-none focus:border-[#7C3AED]"
                  />
                  <input
                    type="text"
                    maxLength={200}
                    value={item.title}
                    onFocus={() => setActiveTarget({ field: 'itemTitle', itemId: item.id })}
                    onChange={(e) => updateItem(item.id, { title: e.target.value })}
                    placeholder={isAr ? 'عنوان القانون' : 'Rule title'}
                    className="flex-1 min-w-0 bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-[#7C3AED]"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  maxLength={900}
                  value={item.description}
                  onFocus={() => setActiveTarget({ field: 'itemDescription', itemId: item.id })}
                  onChange={(e) => updateItem(item.id, { description: e.target.value })}
                  placeholder={isAr ? 'شرح القانون...' : 'Rule description...'}
                  className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-[#7C3AED]"
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right: Authentic Live Discord Embed Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono">
            {selectedChannel ? `#${selectedChannel.name}` : '#rules'}
          </span>
        </div>

        <div className="bg-[#313338] rounded-xl p-3.5 sm:p-4 space-y-2.5 text-start" dir={isAr ? 'rtl' : 'ltr'}>
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
              alt="Zyro"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover"
            />
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold text-white">{t(lang, 'brandName')}</span>
              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#5865F2] text-white rounded">APP</span>
            </div>
          </div>

          {rules.mentionRoleId && (
            <div className="text-xs font-medium text-[#C9CDFB] bg-[#5865F2]/20 inline-block px-1.5 py-0.5 rounded">
              {rules.mentionRoleId === 'everyone'
                ? '@everyone'
                : rules.mentionRoleId === 'here'
                  ? '@here'
                  : `@${mentionRole?.name || 'Role'}`}
            </div>
          )}

          <div
            className="bg-[#2B2D31] rounded-md overflow-hidden border-s-4 p-3.5 space-y-3"
            style={{ borderInlineStartColor: rules.color || '#7C3AED' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0 flex-1">
                {rules.title && (
                  <div className="text-sm font-bold text-white leading-snug">
                    {renderDiscordRichText(rules.title)}
                  </div>
                )}
                {rules.description && (
                  <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                    {renderDiscordRichText(rules.description)}
                  </p>
                )}
              </div>
              {rules.thumbnailUrl && (
                <img
                  src={rules.thumbnailUrl}
                  alt="Thumbnail"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-lg object-cover shrink-0 border border-white/10"
                />
              )}
            </div>

            {rules.items.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {rules.items.map((item) => (
                  <div key={item.id} className="space-y-0.5">
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5 flex-wrap">
                      {item.emoji && <span>{renderDiscordRichText(item.emoji)}</span>}
                      <span>{renderDiscordRichText(item.title)}</span>
                    </div>
                    {item.description && (
                      <div className="text-[11px] text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                        {renderDiscordRichText(item.description)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {rules.imageUrl && (
              <img
                src={rules.imageUrl}
                alt="Rules Banner"
                referrerPolicy="no-referrer"
                className="w-full max-h-48 object-cover rounded-md border border-white/10"
              />
            )}

            {rules.footerText && (
              <div className="text-[10px] text-[#949BA4] pt-1 border-t border-white/5">
                {renderDiscordRichText(rules.footerText)}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
