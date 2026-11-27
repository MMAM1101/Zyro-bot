import React, { useState } from 'react';
import { ImagePlus, MessageSquareQuote, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { AutoReplyRule, GuildConfig, GuildResources, Language } from '../types';
import { t } from '../i18n/translations';

interface AutoSendViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
}

export function AutoSendView({
  lang,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
}: AutoSendViewProps) {
  const [uploadingLine, setUploadingLine] = useState(false);
  const [uploadingReplyId, setUploadingReplyId] = useState<string | null>(null);
  const [lineNaturalSize, setLineNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const selectedChannels = config.autoLineChannelIds || [];
  const autoReplies = config.autoReplies || [];

  const toggleLineChannel = (channelId: string) => {
    if (selectedChannels.includes(channelId)) {
      onChangeConfig({ autoLineChannelIds: selectedChannels.filter((id) => id !== channelId) });
    } else if (selectedChannels.length < 30) {
      onChangeConfig({ autoLineChannelIds: [...selectedChannels, channelId] });
    }
  };

  const handleUploadLineImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLine(true);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        setLineNaturalSize(null);
        onChangeConfig({ autoLineImageUrl: url, autoLineEnabled: true });
      }
    } finally {
      setUploadingLine(false);
      e.target.value = '';
    }
  };

  const handleAddRule = (preset?: Partial<AutoReplyRule>) => {
    if (autoReplies.length >= 50) return;
    const next: AutoReplyRule = {
      id: `ar_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      enabled: true,
      trigger: preset?.trigger ?? '',
      matchMode: preset?.matchMode ?? 'exact',
      replyType: preset?.replyType ?? 'text',
      replyText: preset?.replyText ?? '',
      replyImageUrl: preset?.replyImageUrl ?? '',
      channelId: preset?.channelId ?? '',
      replyAsReply: preset?.replyAsReply !== false,
    };
    onChangeConfig({ autoReplies: [next, ...autoReplies] });
  };

  const handleUpdateRule = (id: string, patch: Partial<AutoReplyRule>) => {
    onChangeConfig({
      autoReplies: autoReplies.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const handleRemoveRule = (id: string) => {
    onChangeConfig({
      autoReplies: autoReplies.filter((r) => r.id !== id),
    });
  };

  const handleUploadRuleImage = async (e: React.ChangeEvent<HTMLInputElement>, ruleId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReplyId(ruleId);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        const current = autoReplies.find((r) => r.id === ruleId);
        handleUpdateRule(ruleId, {
          replyImageUrl: url,
          replyType: current?.replyType === 'text' ? 'both' : current?.replyType || 'image',
        });
      }
    } finally {
      setUploadingReplyId(null);
      e.target.value = '';
    }
  };

  const firstPreviewRule = autoReplies.find((r) => r.enabled && r.trigger.trim()) || {
    id: 'sample',
    enabled: true,
    trigger: '.',
    matchMode: 'exact' as const,
    replyType: 'text' as const,
    replyText: 'اللهم صلّ على محمد🤍.',
    replyImageUrl: '',
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      <div className="xl:col-span-7 space-y-5 sm:space-y-6 min-w-0">
        {/* Section 1: Auto-Line / Small Image After Every Message */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="border-b border-purple-950/60 pb-4 space-y-1">
            <h2 className="text-base font-semibold text-white">{t(lang, 'autoLineTitle')}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">{t(lang, 'autoLineDesc')}</p>
          </div>

          <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'autoLineEnableLabel')}</span>
            <input
              type="checkbox"
              checked={Boolean(config.autoLineEnabled)}
              onChange={(e) => onChangeConfig({ autoLineEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
            />
          </label>

          {/* Upload Small Line / Image */}
          <div className="space-y-3 border-t border-purple-950/60 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'autoLineImageLabel')}
              </label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{uploadingLine ? t(lang, 'uploadingBanner') : t(lang, 'autoLineUploadBtn')}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleUploadLineImage(e)}
                    className="hidden"
                  />
                </label>
                {config.autoLineImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLineNaturalSize(null);
                      onChangeConfig({ autoLineImageUrl: '' });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-red-400 hover:text-red-300 bg-red-950/30 border border-red-900/50 rounded-lg transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t(lang, 'removeBannerBtn')}</span>
                  </button>
                )}
              </div>
            </div>

            {config.autoLineImageUrl && (
              <div className="bg-[#08070F] border border-purple-900/60 rounded-lg p-3 space-y-2">
                <img
                  src={config.autoLineImageUrl}
                  alt="Auto Line"
                  referrerPolicy="no-referrer"
                  onLoad={(e) =>
                    setLineNaturalSize({
                      w: e.currentTarget.naturalWidth,
                      h: e.currentTarget.naturalHeight,
                    })
                  }
                  className="max-w-full max-h-28 mx-auto object-contain rounded"
                />
                {lineNaturalSize && (
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 text-center" dir="ltr">
                    {lineNaturalSize.w} × {lineNaturalSize.h} px
                  </div>
                )}
              </div>
            )}

            {/* Optional Small Divider Resize */}
            <div className="space-y-2 bg-[#08070F] border border-purple-950/80 rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">{t(lang, 'autoLineDimensionsHint')}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeConfig({ autoLineWidth: 0, autoLineHeight: 0 })}
                    className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                      !config.autoLineWidth && !config.autoLineHeight
                        ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                        : 'bg-[#12101E] border-purple-950/80 text-slate-300'
                    }`}
                  >
                    {lang === 'ar' ? 'الحجم الأصلي' : 'Original'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeConfig({ autoLineWidth: 600, autoLineHeight: 16 })}
                    className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                      config.autoLineWidth === 600 && config.autoLineHeight === 16
                        ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                        : 'bg-[#12101E] border-purple-950/80 text-slate-300'
                    }`}
                  >
                    {lang === 'ar' ? 'خط رفيع (600×16)' : 'Thin Line (600×16)'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400">
                    {lang === 'ar' ? 'العرض (Width px)' : 'Width (px)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1600}
                    value={config.autoLineWidth ?? 0}
                    onChange={(e) =>
                      onChangeConfig({
                        autoLineWidth: Math.min(1600, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400">
                    {lang === 'ar' ? 'الارتفاع (Height px)' : 'Height (px)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={config.autoLineHeight ?? 0}
                    onChange={(e) =>
                      onChangeConfig({
                        autoLineHeight: Math.min(1000, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Target Channels Multi-Select */}
          <div className="space-y-2 border-t border-purple-950/60 pt-4">
            <label className="block text-xs font-medium text-slate-300">
              {t(lang, 'autoLineChannelsLabel')}
            </label>
            {resources.textChannels.length === 0 ? (
              <p className="text-[11px] text-slate-500">{t(lang, 'noChannelsFound')}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {resources.textChannels.map((ch) => {
                  const active = selectedChannels.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleLineChannel(ch.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                        active
                          ? 'bg-[#7C3AED] border-[#7C3AED] text-white font-medium'
                          : 'bg-[#08070F] border-purple-950/80 text-slate-300 hover:border-[#7C3AED]/70'
                      }`}
                    >
                      <span className="truncate max-w-[160px]"># {ch.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Auto-Reply Triggers */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-white">{t(lang, 'autoReplyTitle')}</h3>
              <p className="text-xs text-slate-400">{t(lang, 'autoReplyDesc')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleAddRule({
                    trigger: '.',
                    matchMode: 'exact',
                    replyType: 'text',
                    replyText: 'اللهم صلّ على محمد🤍.',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-[#C4B5FD] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t(lang, 'addExampleReplyBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddRule()}
                disabled={autoReplies.length >= 50}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'addAutoReplyBtn')}</span>
              </button>
            </div>
          </div>

          {autoReplies.length === 0 ? (
            <div className="bg-[#08070F] border border-purple-950/80 rounded-xl p-6 text-center space-y-3">
              <MessageSquareQuote className="w-6 h-6 text-[#A78BFA] mx-auto" />
              <p className="text-xs text-slate-400">{t(lang, 'noAutoRepliesYet')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {autoReplies.map((rule) => (
                <div
                  key={rule.id}
                  className="bg-[#08070F] border border-purple-950/80 rounded-xl p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-purple-950/50 pb-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => handleUpdateRule(rule.id, { enabled: e.target.checked })}
                        className="w-4 h-4 accent-[#7C3AED] rounded"
                      />
                      <span>{lang === 'ar' ? 'مفعّل' : 'Enabled'}</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <select
                        value={rule.matchMode}
                        onChange={(e) =>
                          handleUpdateRule(rule.id, {
                            matchMode: e.target.value as AutoReplyRule['matchMode'],
                          })
                        }
                        className="bg-[#12101E] border border-purple-950/80 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <option value="exact">{lang === 'ar' ? 'مطابقة تامة للرسالة' : 'Exact Match'}</option>
                        <option value="contains">{lang === 'ar' ? 'يحتوي على النص' : 'Contains'}</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveRule(rule.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Trigger & Target Channel */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        {lang === 'ar' ? 'الرسالة المستهدفة (مثال: .)' : 'Trigger Message (e.g. .)'}
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={rule.trigger}
                        onChange={(e) => handleUpdateRule(rule.id, { trigger: e.target.value })}
                        placeholder={lang === 'ar' ? 'اكتب الكلمة أو الرمز مثل .' : 'Trigger text...'}
                        className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        {lang === 'ar' ? 'نطاق الروم (اختياري)' : 'Channel Scope (Optional)'}
                      </label>
                      <select
                        value={rule.channelId || ''}
                        onChange={(e) => handleUpdateRule(rule.id, { channelId: e.target.value })}
                        className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                      >
                        <option value="">{lang === 'ar' ? 'كل الرومات' : 'All Channels'}</option>
                        {resources.textChannels.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            # {ch.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Reply Type (Text, Image, or Both) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        {lang === 'ar' ? 'نوع الرد' : 'Reply Type'}
                      </label>
                      <div className="grid grid-cols-3 gap-1 bg-[#12101E] border border-purple-950/80 p-1 rounded-lg">
                        {(
                          [
                            ['text', lang === 'ar' ? 'رسالة' : 'Text'],
                            ['image', lang === 'ar' ? 'صورة' : 'Image'],
                            ['both', lang === 'ar' ? 'الاثنين' : 'Both'],
                          ] as const
                        ).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => handleUpdateRule(rule.id, { replyType: mode })}
                            className={`py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors ${
                              rule.replyType === mode
                                ? 'bg-[#7C3AED] text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center gap-2 px-3 py-2 bg-[#12101E] border border-purple-950/80 rounded-lg text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.replyAsReply !== false}
                        onChange={(e) => handleUpdateRule(rule.id, { replyAsReply: e.target.checked })}
                        className="accent-[#7C3AED] rounded"
                      />
                      <span>
                        {lang === 'ar' ? 'رد مباشر (Reply) على رسالة العضو' : 'Direct Reply to user message'}
                      </span>
                    </label>
                  </div>

                  {/* Text Response */}
                  {rule.replyType !== 'image' && (
                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        {lang === 'ar' ? 'نص الرد التلقائي' : 'Reply Message'}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={1500}
                        value={rule.replyText}
                        onChange={(e) => handleUpdateRule(rule.id, { replyText: e.target.value })}
                        placeholder="اللهم صلّ على محمد🤍."
                        className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                  )}

                  {/* Image Response */}
                  {rule.replyType !== 'text' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {lang === 'ar' ? 'صورة الرد التلقائي' : 'Reply Image'}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-[#12101E] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg cursor-pointer transition-colors">
                            <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                            <span>
                              {uploadingReplyId === rule.id
                                ? t(lang, 'uploadingBanner')
                                : lang === 'ar'
                                  ? 'رفع صورة للرد'
                                  : 'Upload Reply Image'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => void handleUploadRuleImage(e, rule.id)}
                              className="hidden"
                            />
                          </label>
                          {rule.replyImageUrl && (
                            <button
                              type="button"
                              onClick={() => handleUpdateRule(rule.id, { replyImageUrl: '' })}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-red-400 bg-red-950/30 border border-red-900/50 rounded-lg"
                            >
                              <X className="w-3 h-3" />
                              <span>{t(lang, 'removeBannerBtn')}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {rule.replyImageUrl && (
                        <img
                          src={rule.replyImageUrl}
                          alt="Reply Attachment"
                          referrerPolicy="no-referrer"
                          className="max-h-36 rounded-lg border border-purple-900/60 object-contain"
                        />
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Live Discord Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono">
            {selectedChannels.length > 0
              ? `#${resources.textChannels.find((c) => c.id === selectedChannels[0])?.name || 'general'}`
              : '#general'}
          </span>
        </div>

        <div className="bg-[#313338] rounded-xl p-4 space-y-4 text-start" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          {/* Sample User Trigger Message */}
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
              S
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white">Saud</div>
              <p className="text-xs text-[#DBDEE1] mt-0.5">{firstPreviewRule.trigger}</p>
            </div>
          </div>

          {/* Bot Auto-Reply Preview */}
          <div className="flex items-start gap-2.5">
            <img
              src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
              alt="Zyro"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0"
            />
            <div className="min-w-0 space-y-1.5 flex-1">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-white">{t(lang, 'brandName')}</span>
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#5865F2] text-white rounded">APP</span>
              </div>
              {firstPreviewRule.replyType !== 'image' && firstPreviewRule.replyText && (
                <p className="text-xs text-[#DBDEE1] whitespace-pre-wrap">{firstPreviewRule.replyText}</p>
              )}
              {firstPreviewRule.replyType !== 'text' && firstPreviewRule.replyImageUrl && (
                <img
                  src={firstPreviewRule.replyImageUrl}
                  alt="Reply preview"
                  referrerPolicy="no-referrer"
                  className="max-h-36 rounded-lg border border-white/10 object-contain"
                />
              )}
            </div>
          </div>

          {/* Bot Auto-Line After Every Message */}
          {config.autoLineEnabled && config.autoLineImageUrl && (
            <div className="flex items-start gap-2.5 pt-2 border-t border-white/5">
              <img
                src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
                alt="Zyro"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0 space-y-1.5 flex-1">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-semibold text-white">{t(lang, 'brandName')}</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#5865F2] text-white rounded">APP</span>
                </div>
                <img
                  src={config.autoLineImageUrl}
                  alt="Auto Line"
                  referrerPolicy="no-referrer"
                  style={{
                    maxHeight:
                      config.autoLineHeight && config.autoLineHeight > 0
                        ? `${Math.min(140, config.autoLineHeight)}px`
                        : '80px',
                  }}
                  className="max-w-full object-contain rounded"
                />
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
