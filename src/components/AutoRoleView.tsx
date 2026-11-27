import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { AutoRoleSettings, GuildConfig, GuildResources, Language, SelfRoleItem } from '../types';
import { createDefaultAutoRoleSettings } from '../lib/defaults';
import { t } from '../i18n/translations';

interface AutoRoleViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onSyncExisting: (roleIds: string[]) => Promise<{ ok?: boolean; updatedCount?: number }>;
  onPublishSelfRolePanel: (autoRole: AutoRoleSettings) => Promise<{ ok?: boolean }>;
}

export function AutoRoleView({
  lang,
  config,
  resources,
  onChangeConfig,
  onSyncExisting,
  onPublishSelfRolePanel,
}: AutoRoleViewProps) {
  const [syncing, setSyncing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [showAdvancedAutoRole, setShowAdvancedAutoRole] = useState(false);

  const ar: AutoRoleSettings = {
    ...createDefaultAutoRoleSettings(),
    ...(config.autoRole || {}),
  };

  const selectableRoles = resources.roles.filter((r) => !r.managed);

  const updateAutoRole = (patch: Partial<AutoRoleSettings>, syncLegacyId?: string) => {
    const next: AutoRoleSettings = { ...ar, ...patch };
    const cfgPatch: Partial<GuildConfig> = { autoRole: next };
    if (syncLegacyId !== undefined) {
      cfgPatch.autoRoleId = syncLegacyId;
    } else if (patch.humanRoleIds) {
      cfgPatch.autoRoleId = patch.humanRoleIds[0] || '';
    }
    onChangeConfig(cfgPatch);
  };

  const toggleJoinRole = (field: 'humanRoleIds' | 'botRoleIds', roleId: string) => {
    const current = ar[field] || [];
    const next = current.includes(roleId)
      ? current.filter((id) => id !== roleId)
      : [...current, roleId];
    updateAutoRole({ [field]: next } as Partial<AutoRoleSettings>);
  };

  const handleSyncExisting = async () => {
    const roleIds = Array.from(
      new Set([...(ar.humanRoleIds || []), ...(config.autoRoleId ? [config.autoRoleId] : [])].filter(Boolean))
    );
    setSyncing(true);
    try {
      await onSyncExisting(roleIds);
    } finally {
      setSyncing(false);
    }
  };

  const addSelfRoleItem = () => {
    const nextItem: SelfRoleItem = {
      id: `sr_${Date.now()}`,
      roleId: selectableRoles[0]?.id || '',
      label: selectableRoles[0]?.name || (lang === 'ar' ? 'رتبة جديدة' : 'New Role'),
      emoji: '✨',
      description: '',
      buttonStyle: 'primary',
    };
    updateAutoRole({ selfRoleItems: [...(ar.selfRoleItems || []), nextItem] });
  };

  const updateSelfRoleItem = (id: string, patch: Partial<SelfRoleItem>) => {
    const next = (ar.selfRoleItems || []).map((item) => (item.id === id ? { ...item, ...patch } : item));
    updateAutoRole({ selfRoleItems: next });
  };

  const removeSelfRoleItem = (id: string) => {
    updateAutoRole({
      selfRoleItems: (ar.selfRoleItems || []).filter((item) => item.id !== id),
    });
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishSelfRolePanel(ar);
    } finally {
      setPublishing(false);
    }
  };

  const selectedSelfChannel = resources.textChannels.find((c) => c.id === ar.selfRoleChannelId);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      <div className="xl:col-span-7 space-y-5 sm:space-y-6 min-w-0">
        {/* 1. Simple Join Auto-Role */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="border-b border-purple-950/60 pb-4 space-y-1">
            <h2 className="text-base font-semibold text-white">{t(lang, 'autoRoleSectionTitle')}</h2>
            <p className="text-xs text-slate-400">{t(lang, 'autoRoleSectionDesc')}</p>
          </div>

          <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'autoRoleEnableLabel')}</span>
            <input
              type="checkbox"
              checked={ar.enabled}
              onChange={(e) => updateAutoRole({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded"
            />
          </label>

          {/* Human Auto-Roles Multi-Select */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
              <UserCheck className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{t(lang, 'autoRoleHumanRolesLabel')}</span>
            </div>
            {selectableRoles.length === 0 ? (
              <div className="text-[11px] text-slate-500 bg-[#08070F] border border-purple-950/70 rounded-lg p-3">
                {lang === 'ar' ? 'لا توجد رتب متاحة في السيرفر.' : 'No assignable roles found.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto bg-[#08070F] border border-purple-950/80 rounded-lg p-3">
                {selectableRoles.map((role) => {
                  const active = (ar.humanRoleIds || []).includes(role.id) || config.autoRoleId === role.id;
                  return (
                    <label
                      key={role.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-white'
                          : 'border-purple-950/50 text-slate-300 hover:border-purple-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleJoinRole('humanRoleIds', role.id)}
                        className="accent-[#7C3AED] shrink-0"
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: role.color || '#7C3AED' }}
                      />
                      <span className="truncate">@ {role.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncExisting()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1A1530] hover:bg-[#231C40] border border-purple-800/70 text-purple-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? t(lang, 'autoRoleSyncingBtn') : t(lang, 'autoRoleSyncExistingBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdvancedAutoRole((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{lang === 'ar' ? 'خيارات إضافية' : 'Extra Options'}</span>
              {showAdvancedAutoRole ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showAdvancedAutoRole && (
            <div className="pt-3 border-t border-purple-950/60 space-y-4">
              <div className="space-y-2.5">
                <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
                  <span className="text-xs font-medium text-slate-200">{t(lang, 'autoRoleIgnoreBotsLabel')}</span>
                  <input
                    type="checkbox"
                    checked={ar.ignoreBots}
                    onChange={(e) => updateAutoRole({ ignoreBots: e.target.checked })}
                    className="w-4 h-4 accent-[#7C3AED] rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
                  <div className="flex items-center gap-2 min-w-0">
                    <History className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                    <span className="text-xs font-medium text-slate-200">{t(lang, 'autoRoleRestoreLabel')}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={ar.restoreOnRejoin}
                    onChange={(e) => updateAutoRole({ restoreOnRejoin: e.target.checked })}
                    className="w-4 h-4 accent-[#7C3AED] rounded"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <Bot className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{t(lang, 'autoRoleBotRolesLabel')}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto bg-[#08070F] border border-purple-950/80 rounded-lg p-3">
                  {selectableRoles.map((role) => {
                    const active = (ar.botRoleIds || []).includes(role.id);
                    return (
                      <label
                        key={role.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-white'
                            : 'border-purple-950/50 text-slate-300 hover:border-purple-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleJoinRole('botRoleIds', role.id)}
                          className="accent-[#7C3AED] shrink-0"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: role.color || '#7C3AED' }}
                        />
                        <span className="truncate">@ {role.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-400">{t(lang, 'autoRoleDelayLabel')}</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={ar.delaySeconds}
                    onChange={(e) =>
                      updateAutoRole({ delaySeconds: Math.min(300, Math.max(0, Number(e.target.value) || 0)) })
                    }
                    className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-400">{t(lang, 'autoRoleLogChannelLabel')}</label>
                  <select
                    value={ar.logChannelId}
                    onChange={(e) => updateAutoRole({ logChannelId: e.target.value })}
                    className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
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
            </div>
          )}
        </section>

        {/* 2. Self-Assignable Role Panel */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
            <h3 className="text-sm font-semibold text-white">{t(lang, 'selfRolePanelTitle')}</h3>
            <button
              type="button"
              onClick={addSelfRoleItem}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'إضافة رتبة' : 'Add Role'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">
                {lang === 'ar' ? 'الروم' : 'Channel'}
              </label>
              <select
                value={ar.selfRoleChannelId}
                onChange={(e) => updateAutoRole({ selfRoleChannelId: e.target.value })}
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
              <label className="block text-xs text-slate-400">
                {lang === 'ar' ? 'طريقة الاختيار' : 'Display Style'}
              </label>
              <div className="grid grid-cols-2 gap-1.5 bg-[#08070F] border border-purple-950/80 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => updateAutoRole({ selfRoleDisplayMode: 'select_menu' })}
                  className={`py-2 px-2 text-xs rounded-md transition-colors ${
                    ar.selfRoleDisplayMode === 'select_menu' ? 'bg-[#7C3AED] text-white' : 'text-slate-400'
                  }`}
                >
                  {lang === 'ar' ? 'قائمة خيارات' : 'Options List'}
                </button>
                <button
                  type="button"
                  onClick={() => updateAutoRole({ selfRoleDisplayMode: 'buttons' })}
                  className={`py-2 px-2 text-xs rounded-md transition-colors ${
                    ar.selfRoleDisplayMode !== 'select_menu' ? 'bg-[#7C3AED] text-white' : 'text-slate-400'
                  }`}
                >
                  {lang === 'ar' ? 'أزرار' : 'Buttons'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{lang === 'ar' ? 'العنوان' : 'Title'}</label>
              <input
                type="text"
                value={ar.selfRoleTitle}
                onChange={(e) => updateAutoRole({ selfRoleTitle: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{lang === 'ar' ? 'النص' : 'Description'}</label>
              <input
                type="text"
                value={ar.selfRoleDescription}
                onChange={(e) => updateAutoRole({ selfRoleDescription: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 bg-[#08070F] border border-purple-950/80 rounded-lg cursor-pointer">
              <span className="text-xs text-slate-200">
                {lang === 'ar' ? 'السماح بأكثر من رتبة' : 'Allow Multi-Select'}
              </span>
              <input
                type="checkbox"
                checked={ar.selfRoleMultiSelect}
                onChange={(e) => updateAutoRole({ selfRoleMultiSelect: e.target.checked })}
                className="accent-[#7C3AED]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 bg-[#08070F] border border-purple-950/80 rounded-lg cursor-pointer">
              <span className="text-xs text-slate-200">
                {lang === 'ar' ? 'عرض داخل إطار ملون' : 'Show Inside Colored Box'}
              </span>
              <input
                type="checkbox"
                checked={ar.selfRoleUseEmbed}
                onChange={(e) => updateAutoRole({ selfRoleUseEmbed: e.target.checked })}
                className="accent-[#7C3AED]"
              />
            </label>
          </div>

          {/* Self Role Items */}
          <div className="space-y-3">
            {(ar.selfRoleItems || []).length === 0 ? (
              <div className="text-xs text-slate-500 bg-[#08070F] border border-purple-950/70 rounded-lg p-4 text-center">
                {lang === 'ar'
                  ? 'اضغط "إضافة رتبة" عشان يقدر الأعضاء يختارون رتبهم.'
                  : 'Click Add Role so members can pick their own roles.'}
              </div>
            ) : (
              (ar.selfRoleItems || []).map((item) => (
                <div
                  key={item.id}
                  className="bg-[#08070F] border border-purple-950/80 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                >
                  <div className="sm:col-span-5">
                    <select
                      value={item.roleId}
                      onChange={(e) => {
                        const r = selectableRoles.find((x) => x.id === e.target.value);
                        updateSelfRoleItem(item.id, {
                          roleId: e.target.value,
                          label: r ? r.name : item.label,
                        });
                      }}
                      className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2.5 py-2 text-xs text-slate-100"
                    >
                      <option value="">{t(lang, 'selectRolePlaceholder')}</option>
                      {selectableRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          @ {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => updateSelfRoleItem(item.id, { label: e.target.value })}
                      placeholder={lang === 'ar' ? 'الاسم' : 'Label'}
                      className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2.5 py-2 text-xs text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={item.emoji || ''}
                      onChange={(e) => updateSelfRoleItem(item.id, { emoji: e.target.value })}
                      placeholder="✨"
                      className="w-full bg-[#12101E] border border-purple-950/80 rounded px-2 py-2 text-xs text-center text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeSelfRoleItem(item.id)}
                      className="p-2 text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-1 flex justify-end">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={publishing}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishing ? t(lang, 'publishingPanel') : t(lang, 'selfRolePublishBtn')}</span>
            </motion.button>
          </div>
        </section>
      </div>

      {/* Live Discord Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono">
            {selectedSelfChannel ? `#${selectedSelfChannel.name}` : '#roles'}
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
                  ar.selfRoleUseEmbed
                    ? 'bg-[#2B2D31] rounded-md p-3.5 border-s-4 space-y-1.5'
                    : 'space-y-1.5'
                }
                style={ar.selfRoleUseEmbed ? { borderColor: ar.selfRoleColor || '#7C3AED' } : undefined}
              >
                {ar.selfRoleTitle && <div className="text-sm font-bold text-white">{ar.selfRoleTitle}</div>}
                {ar.selfRoleDescription && (
                  <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                    {ar.selfRoleDescription}
                  </p>
                )}
              </div>

              {(ar.selfRoleItems || []).length > 0 &&
                (ar.selfRoleDisplayMode === 'select_menu' ? (
                  <div className="bg-[#1E1F22] border border-white/10 rounded px-3 py-2 text-xs text-slate-300 flex items-center justify-between">
                    <span>{lang === 'ar' ? 'اختر الرتب المناسبة لك...' : 'Select your roles...'}</span>
                    <span className="text-slate-500">▼</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {(ar.selfRoleItems || []).map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium bg-[#5865F2] text-white"
                      >
                        {item.emoji && <span>{item.emoji}</span>}
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
