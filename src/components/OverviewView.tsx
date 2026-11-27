import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Bot, Coins, FileText, MessageSquareHeart, MessageSquareQuote, Mic, Palette, ScrollText, SendHorizontal, Shield, ShieldCheck, Ticket, TrendingUp, UserCheck } from 'lucide-react';
import type {
  AuditLogEntry,
  DiscordGuildSummary,
  GuildConfig,
  GuildResources,
  Language,
  PermissionKey,
} from '../types';
import { t } from '../i18n/translations';

interface OverviewViewProps {
  lang: Language;
  guild: DiscordGuildSummary;
  config: GuildConfig;
  resources: GuildResources;
  logs: AuditLogEntry[];
  onNavigate: (tab: PermissionKey) => void;
  isSiteOwner?: boolean;
}

export function OverviewView({ lang, guild, config, resources, logs, onNavigate, isSiteOwner }: OverviewViewProps) {
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  const modules: Array<{
    key: PermissionKey;
    icon: React.ComponentType<{ className?: string }>;
    titleAr: string;
    titleEn: string;
    statusText: string;
    active: boolean;
  }> = [
    {
      key: 'tickets',
      icon: Ticket,
      titleAr: 'بانل التذاكر',
      titleEn: 'Ticket Panel',
      statusText:
        lang === 'ar'
          ? `${config.ticketSections?.length || 0} أقسام مخصصة`
          : `${config.ticketSections?.length || 0} sections`,
      active: Boolean(config.ticketPanelChannelId),
    },
    {
      key: 'welcome',
      icon: MessageSquareHeart,
      titleAr: 'الترحيب والرتب',
      titleEn: 'Welcome & Auto-Role',
      statusText: config.welcomeEnabled
        ? lang === 'ar'
          ? 'مفعّل'
          : 'Active'
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: config.welcomeEnabled,
    },
    {
      key: 'protection',
      icon: Shield,
      titleAr: 'الحماية التلقائية',
      titleEn: 'Auto-Protection',
      statusText:
        config.antiLinksEnabled || config.antiSpamEnabled || config.antiBanEvasionEnabled || config.antiNukeEnabled
          ? lang === 'ar'
            ? 'نشط'
            : 'Active'
          : lang === 'ar'
            ? 'معطّل'
            : 'Disabled',
      active: Boolean(
        config.antiLinksEnabled || config.antiSpamEnabled || config.antiBanEvasionEnabled || config.antiNukeEnabled
      ),
    },
    {
      key: 'auto_send',
      icon: SendHorizontal,
      titleAr: 'الإرسال التلقائي',
      titleEn: 'Auto-Send & Replies',
      statusText:
        config.autoLineEnabled || (config.autoReplies?.length || 0) > 0
          ? lang === 'ar'
            ? `${config.autoReplies?.length || 0} ردود تلقائية`
            : `${config.autoReplies?.length || 0} auto-replies`
          : lang === 'ar'
            ? 'غير مفعّل'
            : 'Not set',
      active: Boolean(config.autoLineEnabled || (config.autoReplies?.length || 0) > 0),
    },
    {
      key: 'auto_role',
      icon: UserCheck,
      titleAr: 'الأوتو رول',
      titleEn: 'Auto Role',
      statusText: config.autoRole?.enabled
        ? lang === 'ar'
          ? `${config.autoRole.humanRoleIds?.length || 0} رتب تلقائية`
          : `${config.autoRole.humanRoleIds?.length || 0} auto-roles`
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: Boolean(config.autoRole?.enabled),
    },
    {
      key: 'temp_voice',
      icon: Mic,
      titleAr: 'الرومات المؤقتة',
      titleEn: 'Temp Voice',
      statusText: config.tempVoice?.enabled
        ? lang === 'ar'
          ? 'مفعّل'
          : 'Active'
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: Boolean(config.tempVoice?.enabled),
    },
    {
      key: 'colors',
      icon: Palette,
      titleAr: 'الألوان التلقائية',
      titleEn: 'Color Roles',
      statusText: config.colors?.enabled
        ? lang === 'ar'
          ? `${config.colors.items?.length || 0} ألوان`
          : `${config.colors.items?.length || 0} colors`
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: Boolean(config.colors?.enabled),
    },
    {
      key: 'levels',
      icon: TrendingUp,
      titleAr: 'اللفلات والتفاعل',
      titleEn: 'Levels & Activity',
      statusText: config.levels?.enabled
        ? config.levels?.levelUpChannelId
          ? lang === 'ar'
            ? 'مفعّل · روم التنبيه مربوط'
            : 'Active · Channel linked'
          : lang === 'ar'
            ? 'مفعّل (صوتي + كتابي)'
            : 'Active (Text + Voice)'
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: Boolean(config.levels?.enabled),
    },
    {
      key: 'credits',
      icon: Coins,
      titleAr: 'الأرصدة والتحويل',
      titleEn: 'Credits & Transfers',
      statusText: config.credits?.enabled
        ? lang === 'ar'
          ? `أمر الكشف: ${config.credits?.balanceCommandTrigger || '-رصيدي'}`
          : `Trigger: ${config.credits?.balanceCommandTrigger || '-رصيدي'}`
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: Boolean(config.credits?.enabled),
    },
    {
      key: 'say',
      icon: MessageSquareQuote,
      titleAr: 'تكلم البوت',
      titleEn: 'Bot Speech',
      statusText: config.say?.enabled
        ? lang === 'ar'
          ? `الأمر: ${config.say?.commandTrigger || '-قول'}`
          : `Trigger: ${config.say?.commandTrigger || '-قول'}`
        : lang === 'ar'
          ? 'معطّل'
          : 'Disabled',
      active: Boolean(config.say?.enabled),
    },
    {
      key: 'rules',
      icon: ScrollText,
      titleAr: 'لوحة القوانين',
      titleEn: 'Server Rules',
      statusText: config.rulesPanel?.channelId
        ? lang === 'ar'
          ? `${config.rulesPanel?.items?.length || 0} قوانين جاهزة`
          : `${config.rulesPanel?.items?.length || 0} rules configured`
        : lang === 'ar'
          ? 'غير منشورة'
          : 'Not published',
      active: Boolean(config.rulesPanel?.channelId),
    },
    {
      key: 'logs',
      icon: FileText,
      titleAr: 'السجلات واللوقات',
      titleEn: 'Audit Logs',
      statusText: config.logChannelId
        ? lang === 'ar'
          ? 'مربوط بروم'
          : 'Channel linked'
        : lang === 'ar'
          ? 'غير محدد'
          : 'Not set',
      active: Boolean(config.logChannelId),
    },
    {
      key: 'custom_bot',
      icon: Bot,
      titleAr: 'استضافة البوت الخاص',
      titleEn: 'Custom Bot Hosting',
      statusText: lang === 'ar' ? 'تخصيص الحالة والاسم' : 'Presence & identity',
      active: true,
    },
    ...(isSiteOwner
      ? [
          {
            key: 'owner_panel' as PermissionKey,
            icon: ShieldCheck,
            titleAr: 'لوحة مالك الموقع',
            titleEn: 'Site Owner Console',
            statusText: lang === 'ar' ? 'تحكم كامل بالمنصة' : 'Full platform control',
            active: true,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-slate-400">{t(lang, 'serverMembers')}</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {resources.memberCount || guild.memberCount || 0}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-slate-400">{t(lang, 'serverChannels')}</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {resources.textChannels.length}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-slate-400">{t(lang, 'serverCategories')}</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {resources.categories.length}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
          <div className="text-xs text-slate-400">{t(lang, 'serverRoles')}</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {resources.roles.length}
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-200">{t(lang, 'activeModulesTitle')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <motion.button
                key={mod.key}
                type="button"
                whileHover={{ y: -2 }}
                onClick={() => onNavigate(mod.key)}
                className="text-start bg-[#12101E] hover:bg-[#191529] border border-purple-950/70 hover:border-[#7C3AED]/70 rounded-xl p-5 flex items-center justify-between gap-4 transition-colors group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#08070F] border border-purple-950/80 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#A78BFA]" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-100">
                      {lang === 'ar' ? mod.titleAr : mod.titleEn}
                    </div>
                    <div className={`text-xs mt-0.5 ${mod.active ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {mod.statusText}
                    </div>
                  </div>
                </div>
                <ArrowIcon className="w-4 h-4 text-slate-500 group-hover:text-white transition-colors" />
              </motion.button>
            );
          })}
        </div>
      </section>

      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">{t(lang, 'recentActivityTitle')}</h2>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            {lang === 'ar'
              ? 'ستظهر هنا أحداث السيرفر الفعلية فور تفاعل الأعضاء في ديسكورد.'
              : 'Live Discord server events will appear here automatically.'}
          </p>
        ) : (
          <div className="divide-y divide-purple-950/50">
            {logs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <span className="font-mono text-[#A78BFA] me-2">{log.eventType}</span>
                  <span className="text-slate-300">{log.details}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
