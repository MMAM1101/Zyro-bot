import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, ImagePlus, Plus, Send, Trash2, X } from 'lucide-react';
import type {
  GuildConfig,
  GuildResources,
  Language,
  TicketPanelContentMode,
  TicketPanelDisplayMode,
  TicketSection,
} from '../types';
import { t } from '../i18n/translations';

interface TicketsViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
  onPublishPanel: () => Promise<void>;
}

const PRESET_COLORS = ['#7C3AED', '#A855F7', '#10B981', '#F59E0B', '#EF4444'];

export function TicketsView({
  lang,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
  onPublishPanel,
}: TicketsViewProps) {
  const [publishing, setPublishing] = useState(false);
  const [uploadingPanelBanner, setUploadingPanelBanner] = useState(false);
  const [uploadingInsideBanner, setUploadingInsideBanner] = useState(false);
  const [uploadingIconId, setUploadingIconId] = useState<string | null>(null);
  const [previewSelectOpen, setPreviewSelectOpen] = useState(true);
  const [previewInsideOptionsOpen, setPreviewInsideOptionsOpen] = useState(true);

  const sections = config.ticketSections || [];
  const useEmbed = config.ticketPanelUseEmbed !== false;
  const contentMode: TicketPanelContentMode = config.ticketPanelContentMode || 'both';
  const displayMode: TicketPanelDisplayMode = config.ticketPanelDisplayMode === 'select_menu' ? 'select_menu' : 'buttons';
  const claimEnabled = config.ticketClaimEnabled !== false;
  const showText = contentMode !== 'image';
  const showImage = contentMode !== 'text';
  const claimRoleIds = config.ticketClaimRoleIds || [];
  const manageRoleIds = config.ticketManageRoleIds || [];
  const selectableRoles = resources.roles.filter((r) => !r.managed);

  const toggleTicketRole = (field: 'ticketClaimRoleIds' | 'ticketManageRoleIds', roleId: string) => {
    const current = field === 'ticketClaimRoleIds' ? claimRoleIds : manageRoleIds;
    if (current.includes(roleId)) {
      onChangeConfig({ [field]: current.filter((id) => id !== roleId) });
    } else if (current.length < 30) {
      onChangeConfig({ [field]: [...current, roleId] });
    }
  };

  const handleBannerFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'panel' | 'inside'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (target === 'panel') setUploadingPanelBanner(true);
    else setUploadingInsideBanner(true);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        if (target === 'panel') onChangeConfig({ ticketPanelBannerUrl: url });
        else onChangeConfig({ ticketInsideBannerUrl: url });
      }
    } finally {
      if (target === 'panel') setUploadingPanelBanner(false);
      else setUploadingInsideBanner(false);
      e.target.value = '';
    }
  };

  const handleSectionIconFile = async (e: React.ChangeEvent<HTMLInputElement>, secId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingIconId(secId);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        handleUpdateSection(secId, { iconUrl: url, emoji: '' });
      }
    } finally {
      setUploadingIconId(null);
      e.target.value = '';
    }
  };

  const handleAddSection = () => {
    if (sections.length >= 10) return;
    const next: TicketSection = {
      id: `sec_${Date.now()}`,
      label: lang === 'ar' ? 'قسم جديد' : 'New Category',
      emoji: '🎫',
      description: '',
      categoryId: resources.categories[0]?.id || '',
      supportRoleId: resources.roles[0]?.id || '',
      buttonStyle: 'primary',
    };
    onChangeConfig({ ticketSections: [...sections, next] });
  };

  const handleUpdateSection = (id: string, patch: Partial<TicketSection>) => {
    onChangeConfig({
      ticketSections: sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const handleRemoveSection = (id: string) => {
    onChangeConfig({
      ticketSections: sections.filter((s) => s.id !== id),
    });
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishPanel();
    } finally {
      setPublishing(false);
    }
  };

  const selectedChannel = resources.textChannels.find((c) => c.id === config.ticketPanelChannelId);
  const selectPlaceholder =
    config.ticketSelectPlaceholder?.trim() ||
    (lang === 'ar' ? 'اختر القسم المناسب...' : 'Choose the right section...');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      {/* Left/Main: Panel Customizer */}
      <div className="xl:col-span-7 space-y-5 sm:space-y-6 min-w-0">
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-950/60 pb-4">
            <h2 className="text-base font-semibold text-white">{t(lang, 'ticketPanelStudioTitle')}</h2>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={publishing || !config.ticketPanelChannelId}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-md shadow-[#7C3AED]/25"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishing ? t(lang, 'publishingPanel') : t(lang, 'publishPanelBtn')}</span>
            </motion.button>
          </div>

          {/* Target Channel Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              {t(lang, 'ticketTargetChannelLabel')}
            </label>
            <select
              value={config.ticketPanelChannelId}
              onChange={(e) => onChangeConfig({ ticketPanelChannelId: e.target.value })}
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

          {/* Display Style (Embed vs Plain), Content Mode, and Interaction Mode (Buttons vs Options) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketInteractionModeLabel')}
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[#08070F] border border-purple-950/80 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ticketPanelDisplayMode: 'buttons' })}
                  className={`py-2 px-2 text-[11px] font-medium rounded-md transition-colors ${
                    displayMode === 'buttons' ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t(lang, 'modeButtons')}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ticketPanelDisplayMode: 'select_menu' })}
                  className={`py-2 px-2 text-[11px] font-medium rounded-md transition-colors ${
                    displayMode === 'select_menu' ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t(lang, 'modeOptions')}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketPanelDisplayStyleLabel')}
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[#08070F] border border-purple-950/80 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ticketPanelUseEmbed: true })}
                  className={`py-2 px-2 text-[11px] font-medium rounded-md transition-colors ${
                    useEmbed ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t(lang, 'withEmbed')}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ticketPanelUseEmbed: false })}
                  className={`py-2 px-2 text-[11px] font-medium rounded-md transition-colors ${
                    !useEmbed ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t(lang, 'withoutEmbed')}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketContentModeLabel')}
              </label>
              <div className="grid grid-cols-3 gap-1 bg-[#08070F] border border-purple-950/80 p-1 rounded-lg">
                {(
                  [
                    ['both', t(lang, 'modeBoth')],
                    ['text', t(lang, 'modeText')],
                    ['image', t(lang, 'modeImage')],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeConfig({ ticketPanelContentMode: mode })}
                    className={`py-2 px-1.5 text-[11px] font-medium rounded-md transition-colors ${
                      contentMode === mode
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {displayMode === 'select_menu' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketSelectPlaceholderLabel')}
              </label>
              <input
                type="text"
                maxLength={150}
                value={config.ticketSelectPlaceholder ?? ''}
                onChange={(e) => onChangeConfig({ ticketSelectPlaceholder: e.target.value })}
                placeholder={lang === 'ar' ? 'اختر القسم المناسب...' : 'Choose the right section...'}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          )}

          {/* Panel Title & Color (when text or embed applies) */}
          {(showText || useEmbed) && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              {showText && (
                <div className={`${useEmbed ? 'sm:col-span-8' : 'sm:col-span-12'} space-y-1.5`}>
                  <label className="block text-xs font-medium text-slate-300">
                    {t(lang, 'ticketPanelTitleLabel')}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={config.ticketPanelTitle}
                    onChange={(e) => onChangeConfig({ ticketPanelTitle: e.target.value })}
                    className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              )}

              {useEmbed && (
                <div className={`${showText ? 'sm:col-span-4' : 'sm:col-span-12'} space-y-1.5`}>
                  <label className="block text-xs font-medium text-slate-300">
                    {t(lang, 'ticketPanelColorLabel')}
                  </label>
                  <div className="flex items-center gap-2 pt-1">
                    {PRESET_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onChangeConfig({ ticketPanelColor: hex })}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${
                          config.ticketPanelColor === hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                      />
                    ))}
                    <input
                      type="color"
                      value={config.ticketPanelColor || '#7C3AED'}
                      onChange={(e) => onChangeConfig({ ticketPanelColor: e.target.value })}
                      className="w-7 h-7 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Panel Description */}
          {showText && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketPanelDescLabel')}
              </label>
              <textarea
                rows={3}
                maxLength={1500}
                value={config.ticketPanelDescription}
                onChange={(e) => onChangeConfig({ ticketPanelDescription: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          )}

          {/* Panel Banner Upload Only (No URL input) */}
          {showImage && (
            <div className="space-y-3 border-t border-purple-950/60 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="block text-xs font-medium text-slate-300">
                  {t(lang, 'ticketPanelBannerLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{uploadingPanelBanner ? t(lang, 'uploadingBanner') : t(lang, 'uploadBannerBtn')}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleBannerFile(e, 'panel')}
                      className="hidden"
                    />
                  </label>
                  {config.ticketPanelBannerUrl && (
                    <button
                      type="button"
                      onClick={() => onChangeConfig({ ticketPanelBannerUrl: '' })}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-red-400 hover:text-red-300 bg-red-950/30 border border-red-900/50 rounded-lg transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t(lang, 'removeBannerBtn')}</span>
                    </button>
                  )}
                </div>
              </div>

              {config.ticketPanelBannerUrl && (
                <div className="relative rounded-lg overflow-hidden border border-purple-900/60 bg-[#08070F]">
                  <img
                    src={config.ticketPanelBannerUrl}
                    alt="Panel Banner"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-40 object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {/* Inside Ticket Welcome Message + Inside Banner Upload */}
          <div className="space-y-3 border-t border-purple-950/60 pt-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketWelcomeLabel')}
              </label>
              <textarea
                rows={2}
                maxLength={1500}
                value={config.ticketWelcomeMessage}
                onChange={(e) => onChangeConfig({ ticketWelcomeMessage: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="block text-xs font-medium text-slate-300">
                  {t(lang, 'ticketInsideBannerLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{uploadingInsideBanner ? t(lang, 'uploadingBanner') : t(lang, 'uploadBannerBtn')}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleBannerFile(e, 'inside')}
                      className="hidden"
                    />
                  </label>
                  {config.ticketInsideBannerUrl && (
                    <button
                      type="button"
                      onClick={() => onChangeConfig({ ticketInsideBannerUrl: '' })}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-red-400 hover:text-red-300 bg-red-950/30 border border-red-900/50 rounded-lg transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t(lang, 'removeBannerBtn')}</span>
                    </button>
                  )}
                </div>
              </div>

              {config.ticketInsideBannerUrl && (
                <div className="relative rounded-lg overflow-hidden border border-purple-900/60 bg-[#08070F]">
                  <img
                    src={config.ticketInsideBannerUrl}
                    alt="Inside Ticket Banner"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-36 object-cover"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Ticket Claim System, Role Permissions & Optional HTML Log Channel */}
          <div className="space-y-4 border-t border-purple-950/60 pt-4">
            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">{t(lang, 'ticketClaimEnableLabel')}</span>
              <input
                type="checkbox"
                checked={claimEnabled}
                onChange={(e) => onChangeConfig({ ticketClaimEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
              />
            </label>

            {claimEnabled && (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  {t(lang, 'ticketClaimRolesLabel')}
                </label>
                {selectableRoles.length === 0 ? (
                  <p className="text-[11px] text-slate-500">{t(lang, 'selectRolePlaceholder')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectableRoles.map((role) => {
                      const active = claimRoleIds.includes(role.id);
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => toggleTicketRole('ticketClaimRoleIds', role.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                            active
                              ? 'bg-[#7C3AED] border-[#7C3AED] text-white font-medium'
                              : 'bg-[#08070F] border-purple-950/80 text-slate-300 hover:border-[#7C3AED]/70'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: role.color || '#A78BFA' }}
                          />
                          <span className="truncate max-w-[150px]">@{role.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketManageRolesLabel')}
              </label>
              {selectableRoles.length === 0 ? (
                <p className="text-[11px] text-slate-500">{t(lang, 'selectRolePlaceholder')}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectableRoles.map((role) => {
                    const active = manageRoleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => toggleTicketRole('ticketManageRoleIds', role.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                          active
                            ? 'bg-[#7C3AED] border-[#7C3AED] text-white font-medium'
                            : 'bg-[#08070F] border-purple-950/80 text-slate-300 hover:border-[#7C3AED]/70'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: role.color || '#A78BFA' }}
                        />
                        <span className="truncate max-w-[150px]">@{role.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-slate-500">{t(lang, 'ticketRolesFallbackHint')}</p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                {t(lang, 'ticketLogChannelLabel')}
              </label>
              <select
                value={config.ticketLogChannelId || ''}
                onChange={(e) => onChangeConfig({ ticketLogChannelId: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="">{t(lang, 'noLogChannelOption')}</option>
                {resources.textChannels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    # {ch.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Ticket Sections / Buttons / Options Builder */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
            <h3 className="text-sm font-semibold text-white">{t(lang, 'ticketSectionsTitle')}</h3>
            <button
              type="button"
              onClick={handleAddSection}
              disabled={sections.length >= 10}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{t(lang, 'addSectionBtn')}</span>
            </button>
          </div>

          <div className="space-y-4">
            {sections.map((sec) => (
              <div
                key={sec.id}
                className="bg-[#08070F] border border-purple-950/80 rounded-xl p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    {sec.iconUrl ? (
                      <img
                        src={sec.iconUrl}
                        alt={sec.label}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-md object-cover border border-purple-800/70 shrink-0"
                      />
                    ) : (
                      <input
                        type="text"
                        maxLength={6}
                        value={sec.emoji}
                        onChange={(e) => handleUpdateSection(sec.id, { emoji: e.target.value })}
                        className="w-12 shrink-0 text-center bg-[#12101E] border border-purple-950/80 rounded-md px-2 py-1.5 text-xs text-slate-100"
                        placeholder="🎫"
                      />
                    )}
                    <input
                      type="text"
                      maxLength={60}
                      value={sec.label}
                      onChange={(e) => handleUpdateSection(sec.id, { label: e.target.value })}
                      placeholder={lang === 'ar' ? 'اسم القسم / الزر' : 'Section / Option Label'}
                      className="flex-1 min-w-0 bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] bg-[#12101E] border border-purple-900/70 hover:border-[#7C3AED] text-slate-300 rounded-md cursor-pointer transition-colors whitespace-nowrap">
                      <ImagePlus className="w-3 h-3 text-[#A78BFA]" />
                      <span>{uploadingIconId === sec.id ? '...' : t(lang, 'uploadIconBtn')}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => void handleSectionIconFile(e, sec.id)}
                        className="hidden"
                      />
                    </label>
                    {sec.iconUrl && (
                      <button
                        type="button"
                        onClick={() => handleUpdateSection(sec.id, { iconUrl: '' })}
                        className="p-1.5 text-slate-400 hover:text-red-400 transition-colors"
                        title={t(lang, 'removeBannerBtn')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSection(sec.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  maxLength={100}
                  value={sec.description || ''}
                  onChange={(e) => handleUpdateSection(sec.id, { description: e.target.value })}
                  placeholder={
                    lang === 'ar'
                      ? 'وصف القسم (اختياري — اتركه فارغاً إذا لا تريد وصفاً)'
                      : 'Section description (optional — leave blank for no description)'
                  }
                  className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#7C3AED]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      {lang === 'ar' ? 'تصنيف فتح التذكرة' : 'Target Category'}
                    </label>
                    <select
                      value={sec.categoryId}
                      onChange={(e) => handleUpdateSection(sec.id, { categoryId: e.target.value })}
                      className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#7C3AED]"
                    >
                      <option value="">{t(lang, 'selectCategoryPlaceholder')}</option>
                      {resources.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      {lang === 'ar' ? 'رتبة الدعم المسؤولة' : 'Support Role'}
                    </label>
                    <select
                      value={sec.supportRoleId}
                      onChange={(e) => handleUpdateSection(sec.id, { supportRoleId: e.target.value })}
                      className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#7C3AED]"
                    >
                      <option value="">{t(lang, 'selectRolePlaceholder')}</option>
                      {resources.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          @{r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      {lang === 'ar' ? 'لون الزر' : 'Button Color'}
                    </label>
                    <select
                      value={sec.buttonStyle}
                      disabled={displayMode === 'select_menu'}
                      onChange={(e) =>
                        handleUpdateSection(sec.id, {
                          buttonStyle: e.target.value as TicketSection['buttonStyle'],
                        })
                      }
                      className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#7C3AED] disabled:opacity-40"
                    >
                      <option value="primary">{lang === 'ar' ? 'أزرق ديسكورد (Primary)' : 'Blurple (Primary)'}</option>
                      <option value="secondary">{lang === 'ar' ? 'رمادي (Secondary)' : 'Gray (Secondary)'}</option>
                      <option value="success">{lang === 'ar' ? 'أخضر (Success)' : 'Green (Success)'}</option>
                      <option value="danger">{lang === 'ar' ? 'أحمر (Danger)' : 'Red (Danger)'}</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right: Authentic Live Discord Message Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono">
            {selectedChannel ? `#${selectedChannel.name}` : '#support'}
          </span>
        </div>

        {/* Simulated Discord Channel Message */}
        <div className="bg-[#313338] rounded-xl p-3.5 sm:p-4 space-y-3 text-start" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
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

          {useEmbed ? (
            <div
              className="bg-[#2B2D31] rounded-md overflow-hidden border-s-4 p-3.5 space-y-3"
              style={{ borderInlineStartColor: config.ticketPanelColor || '#7C3AED' }}
            >
              {showText && (
                <>
                  <div className="text-sm font-bold text-white">
                    {config.ticketPanelTitle || 'مركز الدعم الفني'}
                  </div>
                  <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                    {config.ticketPanelDescription}
                  </p>
                </>
              )}
              {showImage && config.ticketPanelBannerUrl && (
                <img
                  src={config.ticketPanelBannerUrl}
                  alt="Ticket Banner"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-48 object-cover rounded-md border border-white/10"
                />
              )}
              {showImage && !config.ticketPanelBannerUrl && contentMode === 'image' && (
                <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-600 rounded-md">
                  {lang === 'ar' ? 'ارفع صورة البنر لتظهر هنا' : 'Upload a banner image to preview'}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 ps-1">
              {showText && (
                <div className="space-y-1">
                  {config.ticketPanelTitle && (
                    <div className="text-sm font-bold text-white">{config.ticketPanelTitle}</div>
                  )}
                  <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                    {config.ticketPanelDescription}
                  </p>
                </div>
              )}
              {showImage && config.ticketPanelBannerUrl && (
                <img
                  src={config.ticketPanelBannerUrl}
                  alt="Ticket Banner"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-48 object-cover rounded-lg border border-white/10"
                />
              )}
              {showImage && !config.ticketPanelBannerUrl && contentMode === 'image' && (
                <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-600 rounded-md">
                  {lang === 'ar' ? 'ارفع صورة البنر لتظهر هنا' : 'Upload a banner image to preview'}
                </div>
              )}
            </div>
          )}

          {/* Discord ActionRow Buttons OR Dropdown Options */}
          {displayMode === 'select_menu' ? (
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => setPreviewSelectOpen((v) => !v)}
                className="w-full flex items-center justify-between bg-[#1E1F22] border border-[#1E1F22] hover:border-slate-600 rounded px-3 py-2 text-xs text-[#949BA4]"
              >
                <span className="truncate">{selectPlaceholder}</span>
                <ChevronDown className="w-4 h-4 shrink-0" />
              </button>
              {previewSelectOpen && (
                <div className="bg-[#2B2D31] border border-white/10 rounded-md overflow-hidden divide-y divide-white/5">
                  {sections.map((sec) => (
                    <div key={sec.id} className="px-3 py-2 flex items-center gap-2.5 hover:bg-[#35373C]">
                      {sec.iconUrl ? (
                        <img
                          src={sec.iconUrl}
                          alt={sec.label}
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 rounded object-cover shrink-0"
                        />
                      ) : (
                        <span className="text-sm shrink-0">{sec.emoji || '🎫'}</span>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{sec.label}</div>
                        {sec.description?.trim() && (
                          <div className="text-[10px] text-[#949BA4] truncate">{sec.description}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 pt-1">
              {sections.map((sec) => {
                const btnCls =
                  sec.buttonStyle === 'success'
                    ? 'bg-[#248046] hover:bg-[#1A6334]'
                    : sec.buttonStyle === 'danger'
                      ? 'bg-[#DA373C] hover:bg-[#A12828]'
                      : sec.buttonStyle === 'secondary'
                        ? 'bg-[#4E5058] hover:bg-[#6D6F78]'
                        : 'bg-[#5865F2] hover:bg-[#4752C4]';
                return (
                  <div
                    key={sec.id}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-medium text-white ${btnCls}`}
                  >
                    {sec.iconUrl ? (
                      <img
                        src={sec.iconUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded object-cover"
                      />
                    ) : (
                      sec.emoji && <span>{sec.emoji}</span>
                    )}
                    <span>{sec.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inside Ticket Controls Preview (Claim button + Options menu) */}
        <div className="border-t border-purple-950/60 pt-3 space-y-2.5">
          <div className="text-[11px] font-medium text-slate-400">
            {lang === 'ar' ? 'التحكم داخل التذكرة (استلام + خيارات التعديل):' : 'Inside-Ticket Controls (Claim + Options):'}
          </div>
          <div className="bg-[#313338] rounded-lg p-3 space-y-2 text-start" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            {claimEnabled && (
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#248046] text-xs font-medium text-white">
                  <img
                    src="/assets/aistudio/11_take_ownership_e3b77efe.png"
                    alt=""
                    className="w-4 h-4 rounded object-cover"
                  />
                  <span>{lang === 'ar' ? 'استلام' : 'Claim'}</span>
                </span>
              </div>
            )}
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setPreviewInsideOptionsOpen((v) => !v)}
                className="w-full flex items-center justify-between bg-[#1E1F22] border border-white/10 hover:border-slate-600 rounded px-3 py-2 text-xs text-[#949BA4]"
              >
                <span className="truncate">{lang === 'ar' ? 'تعديل التذكرة...' : 'Edit ticket...'}</span>
                <ChevronDown className="w-4 h-4 shrink-0" />
              </button>
              {previewInsideOptionsOpen && (
                <div className="bg-[#2B2D31] border border-white/10 rounded-md overflow-hidden divide-y divide-white/5 text-[11px]">
                  {claimEnabled && (
                    <div className="px-3 py-1.5 text-slate-200 flex items-center gap-2">
                      <img
                        src="/assets/aistudio/10_transfer_owner_a8e4bbfc.png"
                        alt=""
                        className="w-4 h-4 rounded object-cover shrink-0"
                      />
                      <span>{lang === 'ar' ? 'تحويل الاستلام — اعطها إداري ثاني' : 'Transfer claim'}</span>
                    </div>
                  )}
                  <div className="px-3 py-1.5 text-slate-200 flex items-center gap-2">
                    <img
                      src="/assets/aistudio/07_allow_member_0eab6ea1.png"
                      alt=""
                      className="w-4 h-4 rounded object-cover shrink-0"
                    />
                    <span>{lang === 'ar' ? 'اضافة عضو — دخله التذكرة' : 'Add member'}</span>
                  </div>
                  <div className="px-3 py-1.5 text-slate-200 flex items-center gap-2">
                    <img
                      src="/assets/aistudio/09_kick_voice_a853df81.png"
                      alt=""
                      className="w-4 h-4 rounded object-cover shrink-0"
                    />
                    <span>{lang === 'ar' ? 'ازالة عضو — شله من التذكرة' : 'Remove member'}</span>
                  </div>
                  <div className="px-3 py-1.5 text-slate-200 flex items-center gap-2">
                    <img
                      src="/assets/aistudio/01_rename_08dd9a67.png"
                      alt=""
                      className="w-4 h-4 rounded object-cover shrink-0"
                    />
                    <span>{lang === 'ar' ? 'تغيير الاسم — عدل اسم التذكرة' : 'Rename ticket'}</span>
                  </div>
                  <div className="px-3 py-1.5 text-red-300 flex items-center gap-2">
                    <img
                      src="/assets/aistudio/23_delete_room_742125c4.png"
                      alt=""
                      className="w-4 h-4 rounded object-cover shrink-0"
                    />
                    <span>{lang === 'ar' ? 'قفل التذكرة — انهاء وحفظ' : 'Close ticket'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
