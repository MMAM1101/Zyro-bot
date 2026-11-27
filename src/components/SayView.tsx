import React, { useMemo } from 'react';
import { MessageSquareQuote, ShieldCheck } from 'lucide-react';
import type { GuildConfig, GuildResources, Language, SaySettings } from '../types';
import { createDefaultSaySettings } from '../lib/defaults';
import { t } from '../i18n/translations';

interface SayViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
}

export function SayView({ lang, config, resources, onChangeConfig }: SayViewProps) {
  const isAr = lang === 'ar';

  const say: SaySettings = {
    ...createDefaultSaySettings(),
    ...(config.say || {}),
  };

  const selectableRoles = useMemo(() => resources.roles.filter((r) => !r.managed), [resources.roles]);
  const allowedRoleIds = say.allowedRoleIds || [];
  const ignoredChannelIds = say.ignoredChannelIds || [];

  const updateSay = (patch: Partial<SaySettings>) => {
    onChangeConfig({ say: { ...say, ...patch } });
  };

  const toggleAllowedRole = (roleId: string) => {
    if (allowedRoleIds.includes(roleId)) {
      updateSay({ allowedRoleIds: allowedRoleIds.filter((id) => id !== roleId) });
    } else if (allowedRoleIds.length < 30) {
      updateSay({ allowedRoleIds: [...allowedRoleIds, roleId] });
    }
  };

  const toggleIgnoredChannel = (channelId: string) => {
    if (ignoredChannelIds.includes(channelId)) {
      updateSay({ ignoredChannelIds: ignoredChannelIds.filter((id) => id !== channelId) });
    } else if (ignoredChannelIds.length < 50) {
      updateSay({ ignoredChannelIds: [...ignoredChannelIds, channelId] });
    }
  };

  const trigger = say.commandTrigger?.trim() || '-قول';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      <div className="xl:col-span-7 space-y-5 min-w-0">
        {/* Header + Master Toggle */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <MessageSquareQuote className="w-5 h-5 text-[#A78BFA]" />
              <h2 className="text-base font-bold text-white">
                {isAr ? 'تكلم البوت نيابة عن الإدارة (Say)' : 'Bot Speech Relay (Say Command)'}
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {isAr
                ? 'خصص رتباً وأمراً (مثل -قول)؛ بمجرد كتابة الأمر متبوعاً بالنص، يحذف البوت رسالة الشخص ويرسل النص باسمه فوراً.'
                : 'Assign staff roles and a prefix trigger (e.g. -قول); the bot deletes the author message and reposts the content.'}
            </p>
          </div>

          <label className="inline-flex items-center gap-3 cursor-pointer shrink-0 select-none">
            <span className="text-xs font-medium text-slate-300">
              {say.enabled ? (isAr ? 'مفعّل' : 'Enabled') : isAr ? 'معطّل' : 'Disabled'}
            </span>
            <input
              type="checkbox"
              checked={say.enabled}
              onChange={(e) => updateSay({ enabled: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-[#08070F] border border-purple-900 rounded-full peer peer-checked:bg-[#7C3AED] relative transition-colors after:content-[''] after:absolute after:top-0.5 after:start-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5" />
          </label>
        </section>

        {/* Trigger & Behavior */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                {isAr ? 'الأمر الذي يُكتب قبل النص' : 'Command Trigger Before Text'}
              </label>
              <input
                type="text"
                dir="ltr"
                maxLength={40}
                value={say.commandTrigger}
                onChange={(e) => updateSay({ commandTrigger: e.target.value })}
                placeholder="-قول"
                className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono text-slate-100 outline-none"
              />
              <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                {`${trigger} السلام عليكم ورحمة الله`}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                {isAr ? 'لون الإمبيد (عند تفعيل الإمبيد)' : 'Embed Accent Color'}
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  value={say.embedColor || '#7C3AED'}
                  onChange={(e) => updateSay({ embedColor: e.target.value })}
                  className="w-10 h-10 rounded-lg bg-[#08070F] border border-purple-950/80 cursor-pointer p-1"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={say.embedColor || '#7C3AED'}
                  onChange={(e) => updateSay({ embedColor: e.target.value })}
                  className="flex-1 px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-purple-950/50 pt-4">
            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <span className="text-xs text-slate-200">
                {isAr ? 'حذف رسالة الشخص الأصلية فور الإرسال' : 'Delete Author Original Message Immediately'}
              </span>
              <input
                type="checkbox"
                checked={say.deleteAuthorMessage}
                onChange={(e) => updateSay({ deleteAuthorMessage: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <span className="text-xs text-slate-200">
                {isAr ? 'إرسال النص داخل إمبيد (Embed) بدلاً من نص عادي' : 'Send Output Inside an Embed'}
              </span>
              <input
                type="checkbox"
                checked={say.useEmbed}
                onChange={(e) => updateSay({ useEmbed: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <span className="text-xs text-slate-200">
                {isAr ? 'السماح تلقائياً لأصحاب صلاحية Administrator' : 'Always Allow Server Administrators'}
              </span>
              <input
                type="checkbox"
                checked={say.allowAdmins}
                onChange={(e) => updateSay({ allowAdmins: e.target.checked })}
                className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
              />
            </label>
          </div>
        </section>

        {/* Allowed Roles & Ignored Channels */}
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
              <span>
                {isAr ? 'الرتب المسموح لها باستخدام أمر تكلم البوت' : 'Authorized Roles'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {isAr
                ? 'فقط الأعضاء أصحاب هذه الرتب (أو الأدمنستريتر إذا كان مفعلاً) سيتمكنون من جعل البوت يتكلم.'
                : 'Only members holding one of these roles (or Administrators if enabled) can trigger bot speech.'}
            </p>
            {selectableRoles.length === 0 ? (
              <p className="text-[11px] text-slate-500">{t(lang, 'selectRolePlaceholder')}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectableRoles.map((role) => {
                  const active = allowedRoleIds.includes(role.id);
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => toggleAllowedRole(role.id)}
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

          <div className="space-y-2 pt-3 border-t border-purple-950/50">
            <div className="text-xs font-semibold text-white">
              {isAr ? 'الرومات المستثناة (اختياري)' : 'Ignored Channels (Optional)'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {resources.textChannels.map((ch) => {
                const active = ignoredChannelIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleIgnoredChannel(ch.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                      active
                        ? 'bg-red-950/60 border-red-700 text-red-200 font-medium'
                        : 'bg-[#08070F] border-purple-950/80 text-slate-300 hover:border-[#7C3AED]/70'
                    }`}
                  >
                    # {ch.name}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Live Preview */}
      <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 xl:sticky xl:top-6 min-w-0">
        <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
          <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
          <span className="text-[#A78BFA] font-mono" dir="ltr">
            {trigger}
          </span>
        </div>

        <div className="space-y-3">
          <div className="bg-[#1B1D22] border border-white/10 rounded-lg p-3 space-y-1.5">
            <div className="text-[11px] text-slate-400">
              {isAr ? '١. يكتب الإداري في الشات:' : '1. Authorized member types in chat:'}
            </div>
            <div className="text-xs font-mono text-slate-200 bg-[#08070F] px-3 py-2 rounded" dir="auto">
              {`${trigger} ${isAr ? 'أهلاً بالجميع في السيرفر!' : 'Welcome everyone to the server!'}`}
            </div>
            {say.deleteAuthorMessage && (
              <div className="text-[10px] text-amber-300/90">
                {isAr ? '• يتم حذف هذه الرسالة تلقائياً' : '• Original message is deleted automatically'}
              </div>
            )}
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

            {say.useEmbed ? (
              <div
                className="bg-[#2B2D31] rounded-md p-3 border-s-4 text-xs text-[#DBDEE1]"
                style={{ borderInlineStartColor: say.embedColor || '#7C3AED' }}
              >
                {isAr ? 'أهلاً بالجميع في السيرفر!' : 'Welcome everyone to the server!'}
              </div>
            ) : (
              <div className="ps-10 text-xs text-[#DBDEE1]">
                {isAr ? 'أهلاً بالجميع في السيرفر!' : 'Welcome everyone to the server!'}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
