import React, { useState } from 'react';
import { AlertTriangle, Plus, ShieldAlert, X } from 'lucide-react';
import type { GuildConfig, GuildResources, Language, PunishmentMode } from '../types';
import { t } from '../i18n/translations';

interface ProtectionViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
}

export function ProtectionView({ lang, config, resources, onChangeConfig }: ProtectionViewProps) {
  const isAr = lang === 'ar';
  const [newWord, setNewWord] = useState('');

  const whitelistIds = config.antiNukeWhitelistIds || [];
  const selectableRoles = resources.roles.filter((r) => !r.managed);

  const toggleWhitelistRole = (roleId: string) => {
    if (whitelistIds.includes(roleId)) {
      onChangeConfig({ antiNukeWhitelistIds: whitelistIds.filter((id) => id !== roleId) });
    } else if (whitelistIds.length < 30) {
      onChangeConfig({ antiNukeWhitelistIds: [...whitelistIds, roleId] });
    }
  };

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newWord.trim();
    if (!cleaned || config.blockedWords.includes(cleaned)) return;
    onChangeConfig({ blockedWords: [...config.blockedWords, cleaned].slice(0, 30) });
    setNewWord('');
  };

  const handleRemoveWord = (word: string) => {
    onChangeConfig({ blockedWords: config.blockedWords.filter((w) => w !== word) });
  };

  return (
    <div className="max-w-3xl space-y-5 sm:space-y-6">
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-white border-b border-purple-950/60 pb-4">
          {t(lang, 'protectionTitle')}
        </h2>

        <div className="space-y-3">
          <label className="flex items-center justify-between gap-4 py-2.5 border-b border-purple-950/50 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'antiSpamLabel')}</span>
            <input
              type="checkbox"
              checked={config.antiSpamEnabled}
              onChange={(e) => onChangeConfig({ antiSpamEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded"
            />
          </label>
          <label className="flex items-center justify-between gap-4 py-2.5 border-b border-purple-950/50 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'antiLinksLabel')}</span>
            <input
              type="checkbox"
              checked={config.antiLinksEnabled}
              onChange={(e) => onChangeConfig({ antiLinksEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded"
            />
          </label>
          <label className="flex items-center justify-between gap-4 py-2.5 border-b border-purple-950/50 cursor-pointer">
            <span className="text-xs font-medium text-slate-200">{t(lang, 'antiRaidLabel')}</span>
            <input
              type="checkbox"
              checked={config.antiRaidEnabled}
              onChange={(e) => onChangeConfig({ antiRaidEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'maxMentionsLabel')}</label>
            <input
              type="number"
              min={1}
              max={50}
              value={config.maxMentions}
              onChange={(e) =>
                onChangeConfig({ maxMentions: Math.min(50, Math.max(1, Number(e.target.value) || 5)) })
              }
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'punishmentModeLabel')}</label>
            <select
              value={config.punishmentMode}
              onChange={(e) => onChangeConfig({ punishmentMode: e.target.value as PunishmentMode })}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            >
              <option value="warn">{isAr ? 'تحذير وحذف الرسالة' : 'Warn & Delete'}</option>
              <option value="mute">{isAr ? 'إسكات مؤقت (Timeout)' : 'Temporary Mute'}</option>
              <option value="kick">{isAr ? 'طرد من السيرفر' : 'Kick Member'}</option>
              <option value="ban">{isAr ? 'حظر نهائي' : 'Ban Member'}</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-purple-950/60 pt-4">
          <label className="block text-xs font-medium text-slate-300">{t(lang, 'blockedWordsLabel')}</label>
          <form onSubmit={handleAddWord} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder={t(lang, 'addWordPlaceholder')}
              className="flex-1 min-w-0 bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 text-xs font-medium bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'addWordBtn')}</span>
            </button>
          </form>

          {config.blockedWords.length > 0 && (
            <div className="divide-y divide-purple-950/50 bg-[#08070F] border border-purple-950/80 rounded-lg">
              {config.blockedWords.map((w) => (
                <div key={w} className="flex items-center justify-between px-3.5 py-2 text-xs">
                  <span className="font-mono text-slate-300">{w}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveWord(w)}
                    className="text-slate-500 hover:text-red-400 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Extreme Protection: Anti-Ban-Evasion / Anti-Alt & Anti-Nuke */}
      <section className="bg-[#12101E] border border-red-950/60 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-purple-950/60 pb-4">
          <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-white">
              {isAr ? 'الحماية القصوى (Anti-Alt & Anti-Nuke)' : 'Extreme Security (Anti-Ban-Evasion & Anti-Nuke)'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isAr
                ? 'حماية صارمة ضد دخول الحسابات الجديدة/البديلة بعد الحظر، وضد تخريب السيرفر وحذف الرومات والرتب السريع.'
                : 'Strict defense against newly created alt accounts evading bans, plus instant Anti-Nuke rollback.'}
            </p>
          </div>
        </div>

        {/* Anti-Ban-Evasion & Anti-Alt */}
        <div className="bg-[#08070F] border border-purple-950/70 rounded-xl p-4 space-y-4">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">
                {isAr ? 'منع دخول الحسابات البديلة والمتهربين من الحظر (Anti-Ban-Evasion)' : 'Anti-Ban-Evasion & New Account Filter'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {isAr
                  ? 'إذا تبند شخص ودخل بحساب جديد أو مشابه لليوزر والافاتار أو حساب عمره أقل من الحد، يتنفذ الإجراء تلقائياً.'
                  : 'Automatically kicks or bans brand-new alt accounts or profiles matching recently banned users.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(config.antiBanEvasionEnabled)}
              onChange={(e) => onChangeConfig({ antiBanEvasionEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-purple-950/50">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">
                {isAr ? 'الحد الأدنى لعمر الحساب (بالأيام)' : 'Minimum Account Age (Days)'}
              </label>
              <input
                type="number"
                min={0}
                max={365}
                value={config.altAccountMinAgeDays ?? 7}
                onChange={(e) =>
                  onChangeConfig({
                    altAccountMinAgeDays: Math.max(0, Math.min(365, Number(e.target.value || 0))),
                  })
                }
                className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-100 outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">
                {isAr ? 'الإجراء عند اكتشاف حساب بديل' : 'Evasion / Alt Action'}
              </label>
              <select
                value={config.banEvasionAction || 'kick'}
                onChange={(e) =>
                  onChangeConfig({ banEvasionAction: e.target.value === 'ban' ? 'ban' : 'kick' })
                }
                className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#7C3AED]"
              >
                <option value="kick">{isAr ? 'طرد فوري (Kick)' : 'Instant Kick'}</option>
                <option value="ban">{isAr ? 'حظر فوري (Ban)' : 'Instant Ban'}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Anti-Nuke + Auto Restore */}
        <div className="bg-[#08070F] border border-red-950/60 rounded-xl p-4 space-y-4">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">
                {isAr ? 'مكافحة التخريب الفوري واستعادة المحذوفات (Anti-Nuke)' : 'Anti-Nuke & Automatic Snapshot Restore'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {isAr
                  ? 'إذا حذف عضو أو مشرف رومات أو رتباً أو تبنيد أكثر من الحد خلال ثوانٍ، يتم تبنيده فوراً واستعادة الرومات والرتب المحذوفة تلقائياً.'
                  : 'Instantly bans any non-whitelisted actor deleting channels/roles or banning members above threshold and restores deleted items.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(config.antiNukeEnabled)}
              onChange={(e) => onChangeConfig({ antiNukeEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-purple-950/50">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">
                {isAr ? 'عدد عمليات الحذف المسموح قبل التبنيد' : 'Delete / Ban Threshold'}
              </label>
              <input
                type="number"
                min={2}
                max={20}
                value={config.antiNukeThreshold ?? 3}
                onChange={(e) =>
                  onChangeConfig({
                    antiNukeThreshold: Math.max(2, Math.min(20, Number(e.target.value) || 3)),
                  })
                }
                className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-100 outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">
                {isAr ? 'النافذة الزمنية للمراقبة (بالثواني)' : 'Detection Window (Seconds)'}
              </label>
              <input
                type="number"
                min={3}
                max={60}
                value={config.antiNukeWindowSeconds ?? 12}
                onChange={(e) =>
                  onChangeConfig({
                    antiNukeWindowSeconds: Math.max(3, Math.min(60, Number(e.target.value) || 12)),
                  })
                }
                className="w-full bg-[#12101E] border border-purple-950/80 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-100 outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-purple-950/50">
            <label className="block text-xs font-medium text-slate-300">
              {isAr ? 'الرتب الموثوقة المستثناة من Anti-Nuke (الوايت ليست)' : 'Whitelisted Trusted Roles (Anti-Nuke Bypass)'}
            </label>
            {selectableRoles.length === 0 ? (
              <p className="text-[11px] text-slate-500">{t(lang, 'selectRolePlaceholder')}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {selectableRoles.map((role) => {
                  const active = whitelistIds.includes(role.id);
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => toggleWhitelistRole(role.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                        active
                          ? 'bg-[#7C3AED] border-[#7C3AED] text-white font-medium'
                          : 'bg-[#12101E] border-purple-950/80 text-slate-300 hover:border-[#7C3AED]/70'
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

          <div className="flex items-start gap-2 rounded-lg bg-amber-950/25 border border-amber-900/40 px-3 py-2.5 text-[11px] text-amber-200/90">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {isAr
                ? 'تأكد أن رتبة البوت في ديسكورد أعلى من رتب المشرفين، ومالك السيرفر مستثنى تلقائياً من الحظر.'
                : 'Make sure the bot role is above staff roles in Discord. The server owner is automatically bypassed.'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
