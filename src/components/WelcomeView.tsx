import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, ImagePlus, Sparkles, X } from 'lucide-react';
import type { GuildConfig, GuildResources, Language, WelcomeCardLayout } from '../types';
import { createDefaultWelcomeCardLayout } from '../lib/defaults';
import { t } from '../i18n/translations';

interface WelcomeViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
  onAiWelcomeLayout: (
    prompt: string,
    currentLayout: WelcomeCardLayout
  ) => Promise<{ layout?: WelcomeCardLayout; error?: string }>;
  onPreviewWelcomeCard: (layout: WelcomeCardLayout) => Promise<string | null>;
}

export function WelcomeView({
  lang,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
  onAiWelcomeLayout,
  onPreviewWelcomeCard,
}: WelcomeViewProps) {
  const [uploadingBg, setUploadingBg] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiApplying, setAiApplying] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [serverPreviewDataUrl, setServerPreviewDataUrl] = useState<string | null>(null);

  const selectedWelcomeChannel = resources.textChannels.find((c) => c.id === config.welcomeChannelId);
  const selectedAutoRole = resources.roles.find((r) => r.id === config.autoRoleId);

  const card: WelcomeCardLayout = {
    ...createDefaultWelcomeCardLayout(),
    ...(config.welcomeCard || {}),
  };

  const updateCard = (patch: Partial<WelcomeCardLayout>) => {
    setServerPreviewDataUrl(null);
    onChangeConfig({
      welcomeCard: {
        ...card,
        ...patch,
      },
    });
  };

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        updateCard({ backgroundUrl: url, enabled: true });
      }
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiApplying(true);
    setAiError(null);
    try {
      const result = await onAiWelcomeLayout(aiPrompt.trim(), card);
      if (result.error || !result.layout) {
        setAiError(
          result.error ||
            (lang === 'ar' ? 'تعذر تعديل تصميم الترحيب بالذكاء الاصطناعي.' : 'AI layout update failed.')
        );
        return;
      }
      onChangeConfig({ welcomeCard: result.layout });
      setAiPrompt('');
      const rendered = await onPreviewWelcomeCard(result.layout);
      if (rendered) setServerPreviewDataUrl(rendered);
    } finally {
      setAiApplying(false);
    }
  };

  const handleRenderRealPreview = async () => {
    setRenderingPreview(true);
    try {
      const dataUrl = await onPreviewWelcomeCard(card);
      if (dataUrl) setServerPreviewDataUrl(dataUrl);
    } finally {
      setRenderingPreview(false);
    }
  };

  const renderedPreview = config.welcomeMessage
    .replace(/\{user\}/g, '@saud')
    .replace(/\{server\}/g, config.name)
    .replace(/\{count\}/g, String(resources.memberCount || 120));

  const renderedCardText = (card.customText || '')
    .replace(/\{user\}/g, '@saud')
    .replace(/\{username\}/g, 'Saud')
    .replace(/\{server\}/g, config.name)
    .replace(/\{count\}/g, String(resources.memberCount || 120));

  const insertVar = (token: string) => {
    onChangeConfig({ welcomeMessage: `${config.welcomeMessage} ${token}`.trim() });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      <div className="xl:col-span-7 space-y-5 sm:space-y-6 min-w-0">
        {/* Text Welcome & Leave Settings */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold text-white border-b border-purple-950/60 pb-4">
            {t(lang, 'welcomeTitle')}
          </h2>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">{t(lang, 'welcomeEnableLabel')}</span>
              <input
                type="checkbox"
                checked={config.welcomeEnabled}
                onChange={(e) => onChangeConfig({ welcomeEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded"
              />
            </label>
            <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">{t(lang, 'leaveEnableLabel')}</span>
              <input
                type="checkbox"
                checked={config.leaveEnabled}
                onChange={(e) => onChangeConfig({ leaveEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'welcomeDisplayStyleLabel')}</label>
            <div className="grid grid-cols-2 gap-1.5 bg-[#08070F] border border-purple-950/80 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeConfig({ welcomeUseEmbed: false })}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                  !config.welcomeUseEmbed ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t(lang, 'withoutEmbed')}
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ welcomeUseEmbed: true })}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                  Boolean(config.welcomeUseEmbed) ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t(lang, 'withEmbed')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{t(lang, 'welcomeChannelLabel')}</label>
              <select
                value={config.welcomeChannelId}
                onChange={(e) => onChangeConfig({ welcomeChannelId: e.target.value })}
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

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{t(lang, 'autoRoleLabel')}</label>
              <select
                value={config.autoRoleId}
                onChange={(e) => onChangeConfig({ autoRoleId: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="">{t(lang, 'selectRolePlaceholder')}</option>
                {resources.roles.filter((r) => !r.managed).map((role) => (
                  <option key={role.id} value={role.id}>
                    @ {role.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs text-slate-400">{t(lang, 'welcomeMessageLabel')}</label>
              <div className="flex items-center gap-1.5">
                {['{user}', '{server}', '{count}'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insertVar(v)}
                    className="px-2 py-0.5 text-[11px] font-mono bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-slate-300 rounded"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={3}
              value={config.welcomeMessage}
              onChange={(e) => onChangeConfig({ welcomeMessage: e.target.value })}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
            <p className="text-[11px] text-slate-500">{t(lang, 'variablesHint')}</p>
          </div>

          {config.leaveEnabled && (
            <div className="space-y-4 border-t border-purple-950/60 pt-4">
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">{t(lang, 'leaveChannelLabel')}</label>
                <select
                  value={config.leaveChannelId}
                  onChange={(e) => onChangeConfig({ leaveChannelId: e.target.value })}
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
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">{t(lang, 'leaveMessageLabel')}</label>
                <textarea
                  rows={2}
                  value={config.leaveMessage}
                  onChange={(e) => onChangeConfig({ leaveMessage: e.target.value })}
                  className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            </div>
          )}
        </section>

        {/* AI Welcome Card Image Designer */}
        <section className="bg-[#12101E] border border-purple-900/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-white">{t(lang, 'welcomeCardTitle')}</h3>
            </div>

            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg cursor-pointer transition-colors">
                <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>{uploadingBg ? t(lang, 'uploadingBanner') : t(lang, 'welcomeBgUploadBtn')}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadBg(e)}
                  className="hidden"
                />
              </label>
              {card.backgroundUrl && (
                <button
                  type="button"
                  onClick={() => updateCard({ backgroundUrl: '' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-lg"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t(lang, 'removeBannerBtn')}</span>
                </button>
              )}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'welcomeCardEnableLabel')}</span>
            <input
              type="checkbox"
              checked={card.enabled}
              onChange={(e) => updateCard({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded"
            />
          </label>

          {/* AI Prompt Editor */}
          <form onSubmit={(e) => void handleAiSubmit(e)} className="bg-[#08070F] border border-purple-950/80 rounded-xl p-4 space-y-3">
            <label className="block text-xs font-medium text-[#C4B5FD]">{t(lang, 'welcomeAiPromptLabel')}</label>
            <textarea
              rows={2}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder={t(lang, 'welcomeAiPromptPlaceholder')}
              className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
            {aiError && (
              <div className="rounded-lg px-3 py-2 text-xs bg-red-950/40 border border-red-800/70 text-red-200">
                {aiError}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={renderingPreview}
                onClick={() => void handleRenderRealPreview()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#12101E] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>{renderingPreview ? '...' : t(lang, 'welcomeRenderPreviewBtn')}</span>
              </button>
              <motion.button
                type="submit"
                whileHover={{ scale: aiPrompt.trim() ? 1.02 : 1 }}
                whileTap={{ scale: 0.98 }}
                disabled={aiApplying || !aiPrompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiApplying ? t(lang, 'welcomeAiApplyingBtn') : t(lang, 'welcomeAiApplyBtn')}</span>
              </motion.button>
            </div>
          </form>

          {/* Manual Fine Tuning Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Avatar Controls */}
            <div className="bg-[#08070F] border border-purple-950/80 rounded-xl p-4 space-y-3">
              <div className="font-semibold text-white border-b border-purple-950/60 pb-2">
                {lang === 'ar' ? 'صورة العضو (Avatar)' : 'Member Avatar'}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>{lang === 'ar' ? 'الموضع الأفقي X' : 'Position X'}</span>
                  <span className="font-mono">{card.avatarX}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={card.avatarX}
                  onChange={(e) => updateCard({ avatarX: Number(e.target.value) })}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>{lang === 'ar' ? 'الموضع العمودي Y' : 'Position Y'}</span>
                  <span className="font-mono">{card.avatarY}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={card.avatarY}
                  onChange={(e) => updateCard({ avatarY: Number(e.target.value) })}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>{lang === 'ar' ? 'حجم الصورة' : 'Avatar Size'}</span>
                  <span className="font-mono">{card.avatarSize}%</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={80}
                  value={card.avatarSize}
                  onChange={(e) => updateCard({ avatarSize: Number(e.target.value) })}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <select
                  value={card.avatarShape}
                  onChange={(e) => updateCard({ avatarShape: e.target.value as 'circle' | 'rounded' })}
                  className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1.5 text-[11px] text-slate-200"
                >
                  <option value="circle">{lang === 'ar' ? 'دائري' : 'Circle'}</option>
                  <option value="rounded">{lang === 'ar' ? 'مربع بحواف' : 'Rounded'}</option>
                </select>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={card.avatarBorderColor}
                    onChange={(e) => updateCard({ avatarBorderColor: e.target.value })}
                    className="w-7 h-7 bg-transparent border-0 cursor-pointer"
                  />
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={card.avatarBorderWidth}
                    onChange={(e) => updateCard({ avatarBorderWidth: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="Border px"
                  />
                </div>
              </div>
            </div>

            {/* Username & Text Controls */}
            <div className="bg-[#08070F] border border-purple-950/80 rounded-xl p-4 space-y-3">
              <div className="font-semibold text-white border-b border-purple-950/60 pb-2">
                {lang === 'ar' ? 'الاسم والنص الترحيبي' : 'Username & Text'}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={card.showUsername}
                      onChange={(e) => updateCard({ showUsername: e.target.checked })}
                      className="accent-[#7C3AED]"
                    />
                    <span>{lang === 'ar' ? 'اسم العضو' : 'Username'}</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={card.usernameColor}
                      onChange={(e) => updateCard({ usernameColor: e.target.value })}
                      className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] text-slate-400">{card.usernameSize}px</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={card.usernameX}
                    onChange={(e) => updateCard({ usernameX: Number(e.target.value) || 50 })}
                    className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="X %"
                  />
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={card.usernameY}
                    onChange={(e) => updateCard({ usernameY: Number(e.target.value) || 70 })}
                    className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="Y %"
                  />
                  <input
                    type="number"
                    min={12}
                    max={96}
                    value={card.usernameSize}
                    onChange={(e) => updateCard({ usernameSize: Number(e.target.value) || 34 })}
                    className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="Font Size"
                  />
                </div>
              </div>

              <div className="space-y-1.5 border-t border-purple-950/50 pt-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={card.showText}
                      onChange={(e) => updateCard({ showText: e.target.checked })}
                      className="accent-[#7C3AED]"
                    />
                    <span>{lang === 'ar' ? 'النص الإضافي' : 'Custom Text'}</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={card.textColor}
                      onChange={(e) => updateCard({ textColor: e.target.value })}
                      className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] text-slate-400">{card.textSize}px</span>
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={140}
                  value={card.customText}
                  onChange={(e) => updateCard({ customText: e.target.value })}
                  className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2.5 py-1.5 text-[11px] text-slate-100"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={card.textX}
                    onChange={(e) => updateCard({ textX: Number(e.target.value) || 50 })}
                    className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="X %"
                  />
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={card.textY}
                    onChange={(e) => updateCard({ textY: Number(e.target.value) || 85 })}
                    className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="Y %"
                  />
                  <input
                    type="number"
                    min={10}
                    max={72}
                    value={card.textSize}
                    onChange={(e) => updateCard({ textSize: Number(e.target.value) || 22 })}
                    className="bg-[#12101E] border border-purple-950/80 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                    title="Font Size"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Right: Live Discord Preview + Live Card Layout Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono">
            {selectedWelcomeChannel ? `#${selectedWelcomeChannel.name}` : '#welcome'}
          </span>
        </div>

        <div className="bg-[#313338] rounded-xl p-3.5 sm:p-4 space-y-3">
          <div className="flex items-start gap-3">
            <img
              src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
              alt="Zyro"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-white">{t(lang, 'brandName')}</span>
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#5865F2] text-white rounded">APP</span>
              </div>
              {(() => {
                const cardPreviewNode = card.enabled ? (
                  <div className="rounded-lg overflow-hidden border border-white/10 bg-[#130D24]">
                    {serverPreviewDataUrl ? (
                      <img
                        src={serverPreviewDataUrl}
                        alt="Rendered Welcome Card"
                        className="w-full h-auto block"
                      />
                    ) : (
                      <div
                        className="relative w-full overflow-hidden select-none"
                        style={{
                          aspectRatio: `${card.canvasWidth || 900} / ${card.canvasHeight || 360}`,
                          background: card.backgroundUrl
                            ? undefined
                            : 'linear-gradient(135deg, #130D24 0%, #1E1138 55%, #090711 100%)',
                        }}
                      >
                        {card.backgroundUrl && (
                          <img
                            src={card.backgroundUrl}
                            alt="Welcome Card Background"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover block"
                          />
                        )}

                        {/* Avatar overlay */}
                        <div
                          className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center bg-[#7C3AED] text-white font-bold shadow-lg overflow-hidden"
                          style={{
                            left: `${card.avatarX}%`,
                            top: `${card.avatarY}%`,
                            height: `${card.avatarSize}%`,
                            aspectRatio: '1 / 1',
                            borderRadius: card.avatarShape === 'rounded' ? '18%' : '9999px',
                            border: `${card.avatarBorderWidth}px solid ${card.avatarBorderColor}`,
                          }}
                        >
                          <img
                            src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
                            alt="Avatar Preview"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        {/* Username overlay */}
                        {card.showUsername && (
                          <div
                            className="absolute -translate-y-1/2 font-bold whitespace-nowrap drop-shadow"
                            style={{
                              left: `${card.usernameX}%`,
                              top: `${card.usernameY}%`,
                              transform:
                                card.usernameAlign === 'left'
                                  ? 'translate(0, -50%)'
                                  : card.usernameAlign === 'right'
                                    ? 'translate(-100%, -50%)'
                                    : 'translate(-50%, -50%)',
                              color: card.usernameColor,
                              fontSize: `${Math.max(10, Math.round(card.usernameSize * 0.42))}px`,
                            }}
                          >
                            Saud
                          </div>
                        )}

                        {/* Custom Text overlay */}
                        {card.showText && card.customText && (
                          <div
                            className="absolute -translate-y-1/2 font-semibold whitespace-nowrap drop-shadow"
                            style={{
                              left: `${card.textX}%`,
                              top: `${card.textY}%`,
                              transform:
                                card.textAlign === 'left'
                                  ? 'translate(0, -50%)'
                                  : card.textAlign === 'right'
                                    ? 'translate(-100%, -50%)'
                                    : 'translate(-50%, -50%)',
                              color: card.textColor,
                              fontSize: `${Math.max(9, Math.round(card.textSize * 0.42))}px`,
                            }}
                          >
                            {renderedCardText}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : null;

                if (config.welcomeUseEmbed) {
                  return (
                    <div className="bg-[#2B2D31] rounded-md overflow-hidden border-s-4 border-[#7C3AED] p-3.5 space-y-3">
                      {renderedPreview && (
                        <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                          {renderedPreview}
                        </p>
                      )}
                      {cardPreviewNode}
                    </div>
                  );
                }

                return (
                  <>
                    {renderedPreview && (
                      <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                        {renderedPreview}
                      </p>
                    )}
                    {cardPreviewNode}
                  </>
                );
              })()}

              {selectedAutoRole && (
                <p className="text-[11px] text-emerald-400 pt-1">
                  {lang === 'ar'
                    ? `يُمنح تلقائياً: @${selectedAutoRole.name}`
                    : `Auto-role: @${selectedAutoRole.name}`}
                </p>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
