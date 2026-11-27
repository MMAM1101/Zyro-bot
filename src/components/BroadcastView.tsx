import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Megaphone, Radio, Send } from 'lucide-react';
import type { BroadcastCampaign, GuildConfig, GuildResources, Language } from '../types';
import { t } from '../i18n/translations';

interface BroadcastViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  campaigns: BroadcastCampaign[];
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onSendBroadcast: (payload: {
    title: string;
    message: string;
    targetType: 'all' | 'role' | 'channel';
    targetId?: string;
    targetLabel: string;
  }) => Promise<void>;
}

export function BroadcastView({
  lang,
  config,
  resources,
  campaigns,
  onChangeConfig,
  onSendBroadcast,
}: BroadcastViewProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetType, setTargetType] = useState<'channel' | 'role' | 'all'>('channel');
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [sending, setSending] = useState(false);

  const selectableRoles = useMemo(() => resources.roles.filter((r) => !r.managed), [resources.roles]);

  const activeChannel = resources.textChannels.find((c) => c.id === selectedChannelId);
  const activeRole = selectableRoles.find((r) => r.id === selectedRoleId);
  const relayChannel = resources.textChannels.find((c) => c.id === config.broadcastChannelId);

  const canSubmit =
    title.trim().length > 0 &&
    message.trim().length > 0 &&
    (targetType === 'all' ||
      (targetType === 'channel' && Boolean(selectedChannelId)) ||
      (targetType === 'role' && Boolean(selectedRoleId)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    try {
      const targetId =
        targetType === 'channel' ? selectedChannelId : targetType === 'role' ? selectedRoleId : undefined;
      const targetLabel =
        targetType === 'channel'
          ? `#${activeChannel?.name || selectedChannelId}`
          : targetType === 'role'
            ? `@${activeRole?.name || selectedRoleId}`
            : t(lang, 'targetAll');

      await onSendBroadcast({
        title: title.trim(),
        message: message.trim(),
        targetType,
        targetId,
        targetLabel,
      });
      setTitle('');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Primary Feature: Dedicated Auto-Broadcast Relay Channel inside Discord */}
      <section className="bg-[#12101E] border border-purple-900/70 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-purple-950/60 pb-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#A78BFA]" />
              <h2 className="text-base font-semibold text-white">{t(lang, 'broadcastRelayTitle')}</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{t(lang, 'broadcastRelayDesc')}</p>
          </div>
          {relayChannel && config.broadcastRelayEnabled && (
            <span className="px-2.5 py-1 text-[11px] font-mono bg-[#7C3AED]/20 border border-[#7C3AED]/40 text-[#C4B5FD] rounded-md">
              #{relayChannel.name}
            </span>
          )}
        </div>

        <label className="flex items-center justify-between gap-4 py-2 border-b border-purple-950/50 cursor-pointer">
          <span className="text-xs font-medium text-slate-200">{t(lang, 'broadcastRelayEnable')}</span>
          <input
            type="checkbox"
            checked={Boolean(config.broadcastRelayEnabled)}
            onChange={(e) => onChangeConfig({ broadcastRelayEnabled: e.target.checked })}
            className="w-4 h-4 accent-[#7C3AED] rounded"
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'broadcastChannelLabel')}</label>
            <select
              value={config.broadcastChannelId || ''}
              onChange={(e) => onChangeConfig({ broadcastChannelId: e.target.value })}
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
            <label className="block text-xs text-slate-400">{t(lang, 'broadcastTargetRoleLabel')}</label>
            <select
              value={config.broadcastTargetRoleId || ''}
              onChange={(e) => onChangeConfig({ broadcastTargetRoleId: e.target.value })}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            >
              <option value="">{t(lang, 'allMembersOption')}</option>
              {selectableRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  @ {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 pt-1 cursor-pointer">
          <span className="text-xs text-slate-300">{t(lang, 'broadcastRelayAsEmbed')}</span>
          <input
            type="checkbox"
            checked={Boolean(config.broadcastRelayAsEmbed)}
            onChange={(e) => onChangeConfig({ broadcastRelayAsEmbed: e.target.checked })}
            className="w-4 h-4 accent-[#7C3AED] rounded"
          />
        </label>

        <p className="text-[11px] text-slate-500">
          {lang === 'ar'
            ? 'ملاحظة: بعد تحديد الروم اضغط "حفظ التغييرات" في الأعلى لتفعيل المراقبة المباشرة للروم.'
            : 'Remember to click Save Changes in the top bar after selecting your broadcast channel.'}
        </p>
      </section>

      {/* Secondary: Direct Web Broadcast + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="xl:col-span-7 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5 min-w-0"
        >
          <div className="border-b border-purple-950/60 pb-4 space-y-1">
            <h2 className="text-base font-semibold text-white">{t(lang, 'broadcastTitle')}</h2>
            <p className="text-xs text-slate-400">{t(lang, 'broadcastDesc')}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-400">{t(lang, 'broadcastTarget')}</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as 'channel' | 'role' | 'all')}
                className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="channel">{t(lang, 'targetChannel')}</option>
                <option value="role">{t(lang, 'targetRole')}</option>
                <option value="all">{t(lang, 'targetAll')}</option>
              </select>
            </div>

            {targetType === 'channel' && (
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">{t(lang, 'targetChannelSelect')}</label>
                <select
                  value={selectedChannelId}
                  onChange={(e) => setSelectedChannelId(e.target.value)}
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
            )}

            {targetType === 'role' && (
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">{t(lang, 'targetRoleSelect')}</label>
                <select
                  value={selectedRoleId}
                  onChange={(e) => setSelectedRoleId(e.target.value)}
                  className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="">{t(lang, 'selectRolePlaceholder')}</option>
                  {selectableRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      @ {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'broadcastSubject')}</label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: إعلان هام لأعضاء السيرفر' : 'e.g., Important Server Announcement'}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'broadcastBody')}</label>
            <textarea
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={lang === 'ar' ? 'اكتب نص الإعلان هنا...' : 'Write your announcement content...'}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <div className="flex justify-end pt-1">
            <motion.button
              type="submit"
              whileHover={{ scale: canSubmit ? 1.02 : 1 }}
              whileTap={{ scale: 0.98 }}
              disabled={sending || !canSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? '...' : t(lang, 'sendBroadcastBtn')}</span>
            </motion.button>
          </div>
        </form>

        {/* Live Discord Announcement Embed Preview */}
        <aside className="xl:col-span-5 bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex items-center justify-between text-xs border-b border-purple-950/60 pb-3">
            <span className="font-semibold text-white">{t(lang, 'liveDiscordPreview')}</span>
            <span className="text-[#A78BFA] font-mono">
              {targetType === 'channel'
                ? activeChannel
                  ? `#${activeChannel.name}`
                  : '#channel'
                : targetType === 'role'
                  ? activeRole
                    ? `@${activeRole.name}`
                    : '@role'
                  : t(lang, 'targetAll')}
            </span>
          </div>

          <div className="bg-[#313338] rounded-xl p-3.5 sm:p-4 space-y-3" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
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

            <div className="bg-[#2B2D31] rounded-md p-3.5 border-s-4 border-s-[#7C3AED] space-y-2">
              <div className="text-sm font-bold text-white">
                {title.trim() || (lang === 'ar' ? 'عنوان الإعلان' : 'Announcement Title')}
              </div>
              <p className="text-xs text-[#DBDEE1] leading-relaxed whitespace-pre-wrap">
                {message.trim() ||
                  (lang === 'ar'
                    ? 'سيظهر نص الإعلان هنا كما سيصل للأعضاء أو للروم المحدد.'
                    : 'Your announcement body will appear here inside Discord.')}
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Broadcast History */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-purple-950/60 pb-3">
          <Megaphone className="w-4 h-4 text-[#A78BFA]" />
          <h3 className="text-sm font-semibold text-white">{t(lang, 'broadcastHistoryTitle')}</h3>
        </div>

        {campaigns.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            {lang === 'ar' ? 'لم تُرسل أي حملات برودكاست في هذا السيرفر بعد.' : 'No broadcasts sent for this server yet.'}
          </p>
        ) : (
          <div className="divide-y divide-purple-950/50">
            {campaigns.map((c) => (
              <div key={c.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold text-slate-100">{c.title}</div>
                  <p className="text-slate-400 line-clamp-1">{c.message}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0 text-slate-400">
                  <span className="font-mono text-[#A78BFA]">{c.targetLabel || c.targetType}</span>
                  <span className="font-mono tabular-nums">
                    {c.sentCount} {lang === 'ar' ? 'مستلم' : 'reached'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {new Date(c.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
