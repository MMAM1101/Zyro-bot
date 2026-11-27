import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, ChevronUp, Mic, SlidersHorizontal, Volume2, Wand2 } from 'lucide-react';
import type { GuildConfig, GuildResources, Language, TempVoiceSettings } from '../types';
import { createDefaultTempVoiceSettings } from '../lib/defaults';
import { t } from '../i18n/translations';

interface TempVoiceViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onAutoSetupTempVoice: (tv: TempVoiceSettings) => Promise<{ ok?: boolean }>;
}

const VOICE_OPTIONS: Array<{ ar: string; en: string; icon: string }> = [
  { ar: 'تغيير الاسم', en: 'Rename Room', icon: '/assets/aistudio/01_rename_08dd9a67.png' },
  { ar: 'عدد الأعضاء', en: 'Member Limit', icon: '/assets/aistudio/02_member_limit_193e2030.png' },
  { ar: 'قفل الروم', en: 'Lock Room', icon: '/assets/aistudio/03_lock_8f083be8.png' },
  { ar: 'فتح الروم', en: 'Unlock Room', icon: '/assets/aistudio/04_unlock_915bd5d4.png' },
  { ar: 'إخفاء الروم', en: 'Hide Room', icon: '/assets/aistudio/05_hide_cdaf1a0d.png' },
  { ar: 'إظهار الروم', en: 'Show Room', icon: '/assets/aistudio/06_show_42cfb464.png' },
  { ar: 'السماح لعضو', en: 'Allow Member', icon: '/assets/aistudio/07_allow_member_0eab6ea1.png' },
  { ar: 'منع عضو', en: 'Block Member', icon: '/assets/aistudio/08_ban_367af0d5.png' },
  { ar: 'طرد من الروم', en: 'Kick Member', icon: '/assets/aistudio/09_kick_voice_a853df81.png' },
  { ar: 'نقل الملكية', en: 'Transfer Ownership', icon: '/assets/aistudio/10_transfer_owner_a8e4bbfc.png' },
  { ar: 'استلام الروم', en: 'Claim Ownership', icon: '/assets/aistudio/11_take_ownership_e3b77efe.png' },
  { ar: 'جودة الصوت', en: 'Audio Quality', icon: '/assets/aistudio/12_bitrate_c5b948eb.png' },
  { ar: 'تغيير السيرفر الصوتي', en: 'Voice Region', icon: '/assets/aistudio/13_region_e7b2c809.png' },
  { ar: 'كتم مايك عضو', en: 'Mute Member Mic', icon: '/assets/aistudio/14_mute_member_mic_f1a35b57.png' },
  { ar: 'فك مايك عضو', en: 'Unmute Member Mic', icon: '/assets/aistudio/15_unmute_member_mic_96dd1d61.png' },
  { ar: 'كتم سماعة عضو', en: 'Deafen Member', icon: '/assets/aistudio/16_deafen_member_493546c1.png' },
  { ar: 'فك سماعة عضو', en: 'Undeafen Member', icon: '/assets/aistudio/17_undeafen_member_a81a1fd6.png' },
  { ar: 'كتم الكل', en: 'Mute Everyone', icon: '/assets/aistudio/18_mute_all_mic_b7bfe908.png' },
  { ar: 'فك كتم الكل', en: 'Unmute Everyone', icon: '/assets/aistudio/19_unmute_all_mic_6c7e6857.png' },
  { ar: 'الوضع البطيء للشات', en: 'Chat Slowmode', icon: '/assets/aistudio/20_slowmode_8141dbcc.png' },
  { ar: 'روم انتظار', en: 'Waiting Room', icon: '/assets/aistudio/21_waiting_room_7bbd65dd.png' },
  { ar: 'إعادة ضبط الصلاحيات', en: 'Reset Permissions', icon: '/assets/aistudio/22_reset_permissions_ec278f3a.png' },
  { ar: 'حذف الروم', en: 'Delete Room', icon: '/assets/aistudio/23_delete_room_742125c4.png' },
];

export function TempVoiceView({
  lang,
  config,
  resources,
  onChangeConfig,
  onAutoSetupTempVoice,
}: TempVoiceViewProps) {
  const [settingUp, setSettingUp] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const tv: TempVoiceSettings = {
    ...createDefaultTempVoiceSettings(),
    ...(config.tempVoice || {}),
  };

  const updateTv = (patch: Partial<TempVoiceSettings>) => {
    onChangeConfig({ tempVoice: { ...tv, ...patch } });
  };

  const toggleStaffRole = (roleId: string) => {
    const cur = tv.staffRoleIds || [];
    const next = cur.includes(roleId) ? cur.filter((id) => id !== roleId) : [...cur, roleId];
    updateTv({ staffRoleIds: next });
  };

  const handleAutoSetup = async () => {
    setSettingUp(true);
    try {
      await onAutoSetupTempVoice(tv);
    } finally {
      setSettingUp(false);
    }
  };

  const voiceChannels = resources.voiceChannels || [];
  const selectableRoles = resources.roles.filter((r) => !r.managed);
  const selectedCreator = voiceChannels.find((v) => v.id === tv.creatorChannelId);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      <div className="xl:col-span-7 space-y-5 min-w-0">
        {/* Main Simple Setup */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="border-b border-purple-950/60 pb-4 space-y-1">
            <h2 className="text-base font-semibold text-white">{t(lang, 'tempVoiceTitle')}</h2>
            <p className="text-xs text-slate-400">{t(lang, 'tempVoiceDesc')}</p>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">{t(lang, 'tempVoiceEnableLabel')}</span>
              <input
                type="checkbox"
                checked={tv.enabled}
                onChange={(e) => updateTv({ enabled: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">{t(lang, 'tempVoiceDefaultPrivateLabel')}</span>
              <input
                type="checkbox"
                checked={tv.defaultPrivate}
                onChange={(e) => updateTv({ defaultPrivate: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">{t(lang, 'tempVoiceSendPanelLabel')}</span>
              <input
                type="checkbox"
                checked={tv.sendControlPanel}
                onChange={(e) => updateTv({ sendControlPanel: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded"
              />
            </label>
          </div>

          {/* Creator Room + One-Click Auto Setup */}
          <div className="bg-[#08070F] border border-purple-900/70 rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceCreatorNameLabel')}</label>
                <input
                  type="text"
                  value={tv.creatorChannelName}
                  onChange={(e) => updateTv({ creatorChannelName: e.target.value })}
                  placeholder="create voice"
                  className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceCreatorChannelLabel')}</label>
                <select
                  value={tv.creatorChannelId}
                  onChange={(e) => updateTv({ creatorChannelId: e.target.value })}
                  className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="">
                    {lang === 'ar'
                      ? `تلقائي (${tv.creatorChannelName || 'create voice'})`
                      : `Auto (${tv.creatorChannelName || 'create voice'})`}
                  </option>
                  {voiceChannels.map((vc) => (
                    <option key={vc.id} value={vc.id}>
                      🔊 {vc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'إذا ما سويت روم الإنشاء، البوت يجهزه لك بضغطة زر.'
                  : 'Let the bot create the creator channel automatically.'}
              </span>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                disabled={settingUp}
                onClick={() => void handleAutoSetup()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{settingUp ? '...' : t(lang, 'tempVoiceAutoSetupBtn')}</span>
              </motion.button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceCategoryLabel')}</label>
              <select
                value={tv.categoryId}
                onChange={(e) => updateTv({ categoryId: e.target.value })}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="">{t(lang, 'selectCategoryPlaceholder')}</option>
                {resources.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    📁 {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceLimitLabel')}</label>
              <input
                type="number"
                min={0}
                max={99}
                value={tv.defaultUserLimit}
                onChange={(e) =>
                  updateTv({ defaultUserLimit: Math.min(99, Math.max(0, Number(e.target.value) || 0)) })
                }
                placeholder="0"
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          {/* Optional Advanced Settings Accordion */}
          <div className="border-t border-purple-950/60 pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white py-2 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>{lang === 'ar' ? 'خيارات إضافية (اختياري)' : 'Extra Options (Optional)'}</span>
              </span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="pt-3 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceTemplateLabel')}</label>
                    <input
                      type="text"
                      value={tv.roomNameTemplate}
                      onChange={(e) => updateTv({ roomNameTemplate: e.target.value })}
                      placeholder="{user} Voice"
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceBitrateLabel')}</label>
                    <select
                      value={tv.defaultBitrate}
                      onChange={(e) => updateTv({ defaultBitrate: Number(e.target.value) || 64000 })}
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    >
                      <option value={32000}>32 kbps</option>
                      <option value={64000}>64 kbps</option>
                      <option value={96000}>96 kbps</option>
                      <option value={128000}>128 kbps</option>
                      <option value={256000}>256 kbps</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">{t(lang, 'tempVoiceDeleteDelayLabel')}</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={tv.deleteDelaySeconds}
                      onChange={(e) =>
                        updateTv({ deleteDelaySeconds: Math.min(60, Math.max(0, Number(e.target.value) || 0)) })
                      }
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">
                      {lang === 'ar' ? 'روم إضافي لقائمة التحكم' : 'Extra Text Channel for Panel'}
                    </label>
                    <select
                      value={tv.controlChannelId}
                      onChange={(e) => updateTv({ controlChannelId: e.target.value })}
                      className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                    >
                      <option value="">
                        {lang === 'ar' ? 'داخل شات الفويس نفسه' : 'Inside Voice Chat Only'}
                      </option>
                      {resources.textChannels.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          # {ch.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-400">{lang === 'ar' ? 'لون الرسالة' : 'Accent Color'}</label>
                    <input
                      type="color"
                      value={tv.panelColor || '#7C3AED'}
                      onChange={(e) => updateTv({ panelColor: e.target.value })}
                      className="w-full h-9 bg-[#08070F] border border-purple-950/80 rounded-lg p-1 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-400">
                    {lang === 'ar' ? 'رتب الإدارة المسموح لها بالتحكم بأي روم' : 'Staff Bypass Roles'}
                  </label>
                  <div className="flex flex-wrap gap-1.5 bg-[#08070F] border border-purple-950/80 rounded-lg p-2.5 max-h-28 overflow-y-auto">
                    {selectableRoles.map((r) => {
                      const active = (tv.staffRoleIds || []).includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => toggleStaffRole(r.id)}
                          className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
                            active
                              ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                              : 'bg-[#12101E] border-purple-950/80 text-slate-300 hover:border-purple-700'
                          }`}
                        >
                          @{r.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Live Discord Preview — Options Dropdown Only (No Buttons, Custom Icons, No Numbers) */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="inline-flex items-center gap-1 text-[#A78BFA] font-mono">
            <Volume2 className="w-3.5 h-3.5" />
            <span>{selectedCreator?.name || tv.creatorChannelName || 'create voice'}</span>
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
                className="bg-[#2B2D31] rounded-md p-3.5 border-s-4 space-y-2"
                style={{ borderColor: tv.panelColor || '#7C3AED' }}
              >
                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Mic className="w-4 h-4 text-[#A78BFA]" />
                  <span>{tv.panelTitle || 'التحكم بالروم الصوتي'}</span>
                </div>
                <p className="text-xs text-[#DBDEE1]">{tv.panelDescription}</p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-slate-300">
                  <div>
                    <div className="text-slate-500">{lang === 'ar' ? 'الحد' : 'Limit'}</div>
                    <div className="font-mono">{tv.defaultUserLimit || '∞'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">{lang === 'ar' ? 'الجودة' : 'Bitrate'}</div>
                    <div className="font-mono">{Math.round((tv.defaultBitrate || 64000) / 1000)} kbps</div>
                  </div>
                  <div>
                    <div className="text-slate-500">{lang === 'ar' ? 'الحالة' : 'Access'}</div>
                    <div>{tv.defaultPrivate ? (lang === 'ar' ? 'خاص' : 'Locked') : lang === 'ar' ? 'مفتوح' : 'Open'}</div>
                  </div>
                </div>
              </div>

              {/* Select Menu Only (No Buttons) with Custom Uploaded Icons */}
              <div className="bg-[#1E1F22] border border-white/10 rounded-lg overflow-hidden">
                <div className="px-3 py-2 text-xs text-slate-300 flex items-center justify-between border-b border-white/10">
                  <span>{lang === 'ar' ? 'اختر التعديل المناسب للروم...' : 'Choose a room setting...'}</span>
                  <span className="text-slate-500">▼</span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-white/5 p-1">
                  {VOICE_OPTIONS.map((opt) => (
                    <div
                      key={opt.en}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs text-slate-200 hover:bg-white/5 transition-colors"
                    >
                      <img src={opt.icon} alt="" className="w-4 h-4 object-contain shrink-0" />
                      <span className="truncate">{lang === 'ar' ? opt.ar : opt.en}</span>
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
