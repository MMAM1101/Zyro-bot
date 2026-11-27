import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Crown,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  BotPresenceConfig,
  DiscordRoleItem,
  Language,
  OwnerGuildMemberOption,
  OwnerOverviewResponse,
  ProPlanTierId,
  ToastNotice,
} from '../types';
import { createDefaultBotPresence } from '../lib/defaults';
import { BotPresenceEditor } from './BotPresenceEditor';

interface OwnerPanelViewProps {
  lang: Language;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onToast: (type: ToastNotice['type'], text: string) => void;
  onUploadImage: (file: File) => Promise<string | null>;
  onOpenGuildDashboard: (guildId: string) => void;
  onOpenCustomBotsTab: () => void;
}

type OwnerSubTab = 'main_bot' | 'servers' | 'memberships' | 'policy';

export function OwnerPanelView({
  lang,
  apiFetch,
  onToast,
  onUploadImage,
  onOpenGuildDashboard,
  onOpenCustomBotsTab,
}: OwnerPanelViewProps) {
  const [subTab, setSubTab] = useState<OwnerSubTab>('main_bot');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OwnerOverviewResponse | null>(null);
  const [serverQuery, setServerQuery] = useState('');

  // Main bot form
  const [presence, setPresence] = useState<BotPresenceConfig>(createDefaultBotPresence());
  const [botUsername, setBotUsername] = useState('');
  const [botAvatarUrl, setBotAvatarUrl] = useState('');
  const [customToken, setCustomToken] = useState('');
  const [savingMain, setSavingMain] = useState(false);

  const [grantingGuildId, setGrantingGuildId] = useState<string | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Member membership grant form
  const [grantServerId, setGrantServerId] = useState('');
  const [serverRoles, setServerRoles] = useState<DiscordRoleItem[]>([]);
  const [serverMembers, setServerMembers] = useState<OwnerGuildMemberOption[]>([]);
  const [loadingGuildRes, setLoadingGuildRes] = useState(false);
  const [targetDiscordId, setTargetDiscordId] = useState('');
  const [grantTitle, setGrantTitle] = useState('عضوية VIP');
  const [grantRoleId, setGrantRoleId] = useState('');
  const [grantDurationDays, setGrantDurationDays] = useState('30');
  const [grantingMember, setGrantingMember] = useState(false);
  const [actingMembershipId, setActingMembershipId] = useState<string | null>(null);

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/owner/overview');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        onToast('error', err.error || 'Failed to load owner overview');
        return;
      }
      const data = (await res.json()) as OwnerOverviewResponse;
      setOverview(data);
      setPresence(data.mainBot.presence || createDefaultBotPresence());
      setBotUsername(data.mainBot.username || '');
      setBotAvatarUrl(data.mainBot.avatarUrl || '');
      if (!grantServerId && data.servers.length > 0) {
        setGrantServerId(data.servers[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, grantServerId, onToast]);

  useEffect(() => {
    void loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadGuildResourcesForGrant = useCallback(
    async (guildId: string) => {
      if (!guildId) {
        setServerRoles([]);
        setServerMembers([]);
        return;
      }
      setLoadingGuildRes(true);
      try {
        const res = await apiFetch(`/api/owner/guilds/${guildId}/resources`);
        if (res.ok) {
          const data = (await res.json()) as {
            roles?: DiscordRoleItem[];
            members?: OwnerGuildMemberOption[];
          };
          setServerRoles(data.roles || []);
          setServerMembers(data.members || []);
        } else {
          setServerRoles([]);
          setServerMembers([]);
        }
      } finally {
        setLoadingGuildRes(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    if (subTab === 'memberships' && grantServerId) {
      void loadGuildResourcesForGrant(grantServerId);
    }
  }, [grantServerId, loadGuildResourcesForGrant, subTab]);

  const handleSaveMainBot = async (opts?: { restart?: boolean; clearCustomToken?: boolean }) => {
    setSavingMain(true);
    try {
      const body: Record<string, unknown> = {
        presence,
        username: botUsername.trim() || undefined,
        avatarUrl: botAvatarUrl.trim() || undefined,
      };
      if (customToken.trim()) body.token = customToken.trim();
      if (opts?.restart) body.action = 'restart';
      if (opts?.clearCustomToken) body.clearCustomToken = true;

      const res = await apiFetch('/api/owner/main-bot', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        mainBot?: OwnerOverviewResponse['mainBot'];
        warning?: string;
        error?: string;
      };
      if (!res.ok) {
        onToast('error', data.error || 'Failed to update main bot');
        return;
      }
      setCustomToken('');
      if (data.mainBot) {
        setOverview((prev) => (prev ? { ...prev, mainBot: data.mainBot! } : prev));
        setPresence(data.mainBot.presence);
        setBotUsername(data.mainBot.username || '');
        setBotAvatarUrl(data.mainBot.avatarUrl || '');
      }
      onToast(
        data.warning ? 'warning' : 'success',
        data.warning || (lang === 'ar' ? 'تم تحديث البوت الأساسي بنجاح' : 'Main bot updated live')
      );
    } finally {
      setSavingMain(false);
    }
  };

  const handleSetServerPro = async (guildId: string, planId: ProPlanTierId | 'free') => {
    setGrantingGuildId(guildId);
    try {
      const res = await apiFetch(`/api/owner/guilds/${guildId}/pro`, {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        proLicense?: OwnerOverviewResponse['servers'][number]['proLicense'];
        error?: string;
      };
      if (!res.ok || !data.proLicense) {
        onToast('error', data.error || 'Failed to update license');
        return;
      }
      setOverview((prev) => {
        if (!prev) return prev;
        const nextServers = prev.servers.map((s) =>
          s.id === guildId ? { ...s, proLicense: data.proLicense! } : s
        );
        return {
          ...prev,
          servers: nextServers,
          stats: {
            ...prev.stats,
            proServers: nextServers.filter((s) => s.proLicense.active).length,
          },
        };
      });
      onToast(
        'success',
        data.proLicense.active
          ? lang === 'ar'
            ? 'تم منح عضوية Zyro Pro للسيرفر بنجاح'
            : 'Zyro Pro membership granted'
          : lang === 'ar'
            ? 'تم إلغاء عضوية Pro للسيرفر'
            : 'Pro membership revoked'
      );
    } finally {
      setGrantingGuildId(null);
    }
  };

  const handleGrantMemberMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantServerId) {
      onToast('warning', lang === 'ar' ? 'اختر السيرفر أولاً' : 'Select a server first');
      return;
    }
    const cleanTarget = targetDiscordId.trim();
    if (!/^\d{15,22}$/.test(cleanTarget)) {
      onToast(
        'warning',
        lang === 'ar' ? 'أدخل معرف ديسكورد (User ID) صحيح أو اختر عضواً من القائمة' : 'Enter a valid Discord User ID'
      );
      return;
    }
    setGrantingMember(true);
    try {
      const res = await apiFetch('/api/owner/memberships/grant', {
        method: 'POST',
        body: JSON.stringify({
          guildId: grantServerId,
          targetDiscordId: cleanTarget,
          packageName: grantTitle.trim() || 'عضوية VIP',
          discordRoleId: grantRoleId || undefined,
          durationDays: Math.max(0, Number(grantDurationDays) || 0),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        warning?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast('error', data.error || (lang === 'ar' ? 'تعذر منح العضوية' : 'Failed to grant membership'));
        return;
      }
      setTargetDiscordId('');
      await loadOverview();
      onToast(
        data.warning ? 'warning' : 'success',
        data.warning || (lang === 'ar' ? 'تم منح العضوية للعضو بنجاح' : 'Membership granted successfully')
      );
    } finally {
      setGrantingMember(false);
    }
  };

  const handleUpdateAccessPolicy = async (customBotAccess: 'pro_only' | 'all') => {
    setSavingPolicy(true);
    try {
      const res = await apiFetch('/api/owner/settings', {
        method: 'POST',
        body: JSON.stringify({ customBotAccess }),
      });
      if (!res.ok) return;
      setOverview((prev) =>
        prev ? { ...prev, platformSettings: { customBotAccess } } : prev
      );
      onToast('success', lang === 'ar' ? 'تم تحديث سياسة استضافة البوتات' : 'Policy updated');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleMembershipAction = async (orderId: string, kind: 'resync' | 'revoke') => {
    setActingMembershipId(orderId);
    try {
      const res = await apiFetch(`/api/owner/memberships/${orderId}/${kind}`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onToast('error', data.error || 'Action failed');
        return;
      }
      await loadOverview();
      onToast(
        'success',
        kind === 'revoke'
          ? lang === 'ar'
            ? 'تم سحب وإلغاء العضوية بنجاح'
            : 'Membership revoked'
          : lang === 'ar'
            ? 'تم تسليم الرتبة بنجاح'
            : 'Role synced successfully'
      );
    } finally {
      setActingMembershipId(null);
    }
  };

  const filteredServers = useMemo(() => {
    const list = overview?.servers || [];
    const q = serverQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || s.id.includes(q) || (s.botTag || '').toLowerCase().includes(q)
    );
  }, [overview?.servers, serverQuery]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-[#12101E] border border-[#7C3AED]/50 rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#A78BFA]" />
            <h2 className="text-lg font-bold text-white">
              {lang === 'ar' ? 'لوحة مالك الموقع الكاملة (00.c0)' : 'Site Owner Control Center (00.c0)'}
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            {lang === 'ar'
              ? 'صلاحية كاملة للتحكم بالبوت الأساسي، حالة الاتصال والـ Story Text، جميع السيرفرات، منح وإدارة العضويات، واستضافة البوتات الخاصة.'
              : 'Full administrative control over the main bot, presence/story text, all servers, granting memberships, and hosted bots.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-xs text-slate-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#A78BFA] ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'ar' ? 'تحديث البيانات' : 'Refresh'}</span>
        </button>
      </section>

      {/* Stats Grid */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
            <div className="text-xs text-slate-400">{lang === 'ar' ? 'إجمالي السيرفرات' : 'Total Servers'}</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
              {overview.stats.totalServers}
            </div>
          </div>
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
            <div className="text-xs text-slate-400">{lang === 'ar' ? 'سيرفرات Pro المفعّلة' : 'Active Pro Servers'}</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#C4B5FD]">
              {overview.stats.proServers}
            </div>
          </div>
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
            <div className="text-xs text-slate-400">{lang === 'ar' ? 'عضويات الأعضاء النشطة' : 'Active Member Grants'}</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
              {overview.stats.activeMemberGrants}
            </div>
          </div>
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-5 space-y-1">
            <div className="text-xs text-slate-400">{lang === 'ar' ? 'البوتات الخاصة النشطة' : 'Active Custom Bots'}</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-400">
              {overview.stats.activeCustomBots}
            </div>
          </div>
        </div>
      )}

      {/* Owner Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-purple-950/60 pb-3">
        {(
          [
            { key: 'main_bot', icon: Bot, labelAr: 'البوت الأساسي كامل', labelEn: 'Main Bot Control' },
            { key: 'servers', icon: Server, labelAr: 'السيرفرات وعضوية Pro', labelEn: 'Servers & Pro' },
            { key: 'memberships', icon: UserPlus, labelAr: 'منح وإدارة العضويات', labelEn: 'Grant Memberships' },
            { key: 'policy', icon: Crown, labelAr: 'سياسة البوتات والمستضافة', labelEn: 'Bot Hosting Policy' },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-[#12101E] border border-purple-950/80 text-slate-300 hover:border-[#7C3AED]/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* SubTab 1: Main Bot Full Control */}
      {subTab === 'main_bot' && overview && (
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-950/60 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    overview.mainBot.connected ? 'bg-emerald-400' : 'bg-red-400'
                  }`}
                />
                <span className="text-sm font-bold text-white">
                  {overview.mainBot.botTag || overview.mainBot.username || 'Main Bot'}
                </span>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  ({overview.mainBot.guildCount} {lang === 'ar' ? 'سيرفر' : 'servers'})
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Token: {overview.mainBot.tokenPreview || (overview.mainBot.envTokenConfigured ? 'ENV' : 'Not set')}
                {overview.mainBot.hasCustomToken ? (lang === 'ar' ? ' (توكن مخصص من اللوحة)' : ' (Custom override)') : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {overview.mainBot.inviteUrl && (
                <a
                  href={overview.mainBot.inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-xs text-slate-200"
                >
                  <span>{lang === 'ar' ? 'رابط دعوة البوت الأساسي' : 'Invite Main Bot'}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#A78BFA]" />
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleSaveMainBot({ restart: true })}
                disabled={savingMain}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#191529] border border-purple-900/70 hover:border-[#7C3AED] text-xs text-slate-200"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#A78BFA] ${savingMain ? 'animate-spin' : ''}`} />
                <span>{lang === 'ar' ? 'إعادة تشغيل البوت' : 'Restart Bot'}</span>
              </button>
            </div>
          </div>

          {overview.mainBot.lastError && (
            <div className="bg-red-950/35 border border-red-900/60 rounded-lg px-4 py-2.5 text-xs text-red-300">
              {overview.mainBot.lastError}
            </div>
          )}

          <BotPresenceEditor
            lang={lang}
            presence={presence}
            onChangePresence={setPresence}
            username={botUsername}
            onChangeUsername={setBotUsername}
            avatarUrl={botAvatarUrl}
            onChangeAvatarUrl={setBotAvatarUrl}
            onUploadImage={onUploadImage}
            previewTag={overview.mainBot.botTag || 'Zyro'}
          />

          <div className="space-y-2 pt-2 border-t border-purple-950/60">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <KeyRound className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>
                {lang === 'ar'
                  ? 'تغيير توكن البوت الأساسي (اختياري — يعيد تشغيل البوت بالتوكن الجديد)'
                  : 'Override Main Bot Token (Optional)'}
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                dir="ltr"
                value={customToken}
                onChange={(e) => setCustomToken(e.target.value)}
                placeholder={overview.mainBot.tokenPreview || '••••••••'}
                className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
              />
              {overview.mainBot.hasCustomToken && overview.mainBot.envTokenConfigured && (
                <button
                  type="button"
                  onClick={() => void handleSaveMainBot({ clearCustomToken: true })}
                  disabled={savingMain}
                  className="px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 hover:border-amber-600 text-xs text-amber-300 whitespace-nowrap"
                >
                  {lang === 'ar' ? 'الرجوع لتوكن الاستضافة الأساسي' : 'Revert to Env Token'}
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleSaveMainBot()}
              disabled={savingMain}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingMain
                  ? lang === 'ar'
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : lang === 'ar'
                    ? 'حفظ تعديلات البوت الأساسي'
                    : 'Save Main Bot Settings'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* SubTab 2: All Servers & Pro Grants */}
      {subTab === 'servers' && overview && (
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'جميع السيرفرات المتصلة ومنح عضوية Pro' : 'All Connected Servers & Pro Grants'}
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={serverQuery}
                onChange={(e) => setServerQuery(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث بالاسم أو ID...' : 'Search name or ID...'}
                className="w-full ps-9 pe-3 py-2 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          {filteredServers.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              {lang === 'ar' ? 'لا توجد سيرفرات مطابقة.' : 'No matching servers.'}
            </div>
          ) : (
            <div className="divide-y divide-purple-950/50">
              {filteredServers.map((srv) => (
                <div
                  key={srv.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {srv.iconUrl ? (
                      <img
                        src={srv.iconUrl}
                        alt={srv.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover border border-purple-900/60 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-purple-950/60 flex items-center justify-center text-xs font-bold text-purple-200 shrink-0">
                        {srv.name.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{srv.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {srv.memberCount} {lang === 'ar' ? 'عضو' : 'members'} ·{' '}
                        {srv.handledBy === 'custom'
                          ? `${lang === 'ar' ? 'بوت خاص' : 'Custom Bot'}: ${srv.botTag || ''}`
                          : lang === 'ar'
                            ? 'البوت الأساسي'
                            : 'Main Bot'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                        srv.proLicense.active
                          ? 'bg-[#7C3AED]/15 border-[#7C3AED]/50 text-[#C4B5FD]'
                          : 'bg-[#08070F] border-purple-950/80 text-slate-400'
                      }`}
                    >
                      {srv.proLicense.active ? srv.proLicense.planNameAr : lang === 'ar' ? 'عادي' : 'Standard'}
                    </span>

                    <select
                      aria-label="Pro Plan"
                      disabled={grantingGuildId === srv.id}
                      value={srv.proLicense.active ? srv.proLicense.planId : 'free'}
                      onChange={(e) =>
                        void handleSetServerPro(srv.id, e.target.value as ProPlanTierId | 'free')
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-200 focus:outline-none focus:border-[#7C3AED]"
                    >
                      <option value="free">{lang === 'ar' ? 'بدون Pro (إلغاء)' : 'No Pro (Revoke)'}</option>
                      <option value="pro_30">{lang === 'ar' ? 'منح Pro — شهر' : 'Grant Pro — 1 Month'}</option>
                      <option value="pro_90">{lang === 'ar' ? 'منح Pro — 3 أشهر' : 'Grant Pro — 3 Months'}</option>
                      <option value="pro_365">{lang === 'ar' ? 'منح Pro — سنة' : 'Grant Pro — 1 Year'}</option>
                      <option value="pro_lifetime">{lang === 'ar' ? 'منح Pro — مدى الحياة' : 'Grant Pro — Lifetime'}</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onOpenGuildDashboard(srv.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                    >
                      <span>{lang === 'ar' ? 'إدارة السيرفر' : 'Manage'}</span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SubTab 3: Grant & Manage Member Memberships */}
      {subTab === 'memberships' && overview && (
        <div className="space-y-5">
          {/* Grant Membership Form */}
          <form
            onSubmit={(e) => void handleGrantMemberMembership(e)}
            className="bg-[#12101E] border border-[#7C3AED]/40 rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-950/60 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#A78BFA]" />
                  <span>{lang === 'ar' ? 'منح عضوية لعضو في سيرفر' : 'Grant Membership to a Member'}</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {lang === 'ar'
                    ? 'اختر السيرفر والعضو والرتبة والمدة — يقوم البوت بتسليم الرتبة فوراً ومتابعة انتهاء المدة تلقائياً.'
                    : 'Select the server, member, Discord role, and duration — the bot assigns the role immediately and tracks expiration automatically.'}
                </p>
              </div>
              {loadingGuildRes && (
                <span className="text-[11px] text-[#A78BFA]">
                  {lang === 'ar' ? 'جاري تحميل رتب وأعضاء السيرفر...' : 'Loading roles & members...'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {lang === 'ar' ? 'السيرفر المستهدف' : 'Target Server'}
                </label>
                <select
                  value={grantServerId}
                  onChange={(e) => {
                    setGrantServerId(e.target.value);
                    setGrantRoleId('');
                    setTargetDiscordId('');
                  }}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                >
                  {overview.servers.length === 0 ? (
                    <option value="">{lang === 'ar' ? 'لا توجد سيرفرات متصلة' : 'No connected servers'}</option>
                  ) : (
                    overview.servers.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name} ({srv.memberCount})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {lang === 'ar' ? 'اختر العضو من السيرفر (اختياري)' : 'Pick Member from Server (Optional)'}
                </label>
                <select
                  value={serverMembers.some((m) => m.id === targetDiscordId) ? targetDiscordId : ''}
                  onChange={(e) => {
                    if (e.target.value) setTargetDiscordId(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="">
                    {serverMembers.length > 0
                      ? lang === 'ar'
                        ? '— اختر من قائمة الأعضاء أو أدخل الـ ID —'
                        : '— Select member or paste ID —'
                      : lang === 'ar'
                        ? 'أدخل معرف ديسكورد بالخانة التالية'
                        : 'Enter Discord User ID manually'}
                  </option>
                  {serverMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.globalName} (@{m.username})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {lang === 'ar' ? 'معرف العضو (Discord User ID)' : 'Target Discord User ID'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={targetDiscordId}
                  onChange={(e) => setTargetDiscordId(e.target.value)}
                  placeholder="123456789012345678"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 font-mono placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {lang === 'ar' ? 'اسم العضوية' : 'Membership Title'}
                </label>
                <input
                  type="text"
                  required
                  value={grantTitle}
                  onChange={(e) => setGrantTitle(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: عضوية VIP الذهبية' : 'e.g. VIP Gold'}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {lang === 'ar' ? 'الرتبة الممنوحة في ديسكورد (اختياري)' : 'Discord Role to Assign (Optional)'}
                </label>
                <select
                  value={grantRoleId}
                  onChange={(e) => setGrantRoleId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="">{lang === 'ar' ? 'بدون رتبة (سجل عضوية فقط)' : 'No role (Record only)'}</option>
                  {serverRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      @{r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {lang === 'ar' ? 'مدة العضوية' : 'Duration'}
                </label>
                <select
                  value={grantDurationDays}
                  onChange={(e) => setGrantDurationDays(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="7">{lang === 'ar' ? '7 أيام' : '7 Days'}</option>
                  <option value="30">{lang === 'ar' ? '30 يوماً (شهر)' : '30 Days (1 Month)'}</option>
                  <option value="90">{lang === 'ar' ? '90 يوماً (3 أشهر)' : '90 Days (3 Months)'}</option>
                  <option value="365">{lang === 'ar' ? '365 يوماً (سنة)' : '365 Days (1 Year)'}</option>
                  <option value="0">{lang === 'ar' ? 'دائمة (مدى الحياة)' : 'Lifetime'}</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={grantingMember || overview.servers.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Crown className="w-4 h-4" />
                <span>
                  {grantingMember
                    ? lang === 'ar'
                      ? 'جاري منح العضوية...'
                      : 'Granting...'
                    : lang === 'ar'
                      ? 'منح العضوية الآن'
                      : 'Grant Membership'}
                </span>
              </button>
            </div>
          </form>

          {/* Granted Memberships Ledger */}
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'سجل العضويات الممنوحة' : 'Granted Memberships Log'}
            </h3>
            {overview.orders.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {lang === 'ar' ? 'لا توجد عضويات ممنوحة بعد.' : 'No granted memberships yet.'}
              </p>
            ) : (
              <div className="divide-y divide-purple-950/50">
                {overview.orders.map((ord) => {
                  const isActive = ord.status === 'paid';
                  const expiryLabel = ord.expiresAt
                    ? new Date(ord.expiresAt).toLocaleDateString()
                    : lang === 'ar'
                      ? 'دائمة'
                      : 'Lifetime';
                  return (
                    <div key={ord.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {ord.packageName} · <span className="text-[#C4B5FD]">{ord.guildName}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          @{ord.buyerUsername} ({ord.buyerDiscordId}) ·{' '}
                          {ord.discordRoleName ? `${ord.discordRoleName} · ` : ''}
                          {lang === 'ar' ? `الانتهاء: ${expiryLabel}` : `Expires: ${expiryLabel}`}
                        </div>
                        {ord.roleAssignError && isActive && (
                          <div className="text-[11px] text-amber-300">{ord.roleAssignError}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            isActive
                              ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          {isActive ? (lang === 'ar' ? 'نشطة' : 'Active') : lang === 'ar' ? 'منتهية' : 'Expired'}
                        </span>
                        {isActive && ord.kind === 'server_vip' && ord.discordRoleId && (
                          <button
                            type="button"
                            disabled={actingMembershipId === ord.id}
                            onClick={() => void handleMembershipAction(ord.id, 'resync')}
                            className="px-2.5 py-1 rounded bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-[11px] text-slate-200 disabled:opacity-50"
                          >
                            {lang === 'ar' ? 'إعادة تسليم الرتبة' : 'Resync Role'}
                          </button>
                        )}
                        {isActive && (
                          <button
                            type="button"
                            disabled={actingMembershipId === ord.id}
                            onClick={() => void handleMembershipAction(ord.id, 'revoke')}
                            className="px-2.5 py-1 rounded bg-[#08070F] border border-purple-950/80 hover:border-red-700 text-[11px] text-red-400 disabled:opacity-50"
                          >
                            {lang === 'ar' ? 'إلغاء' : 'Revoke'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SubTab 4: Platform Policy & Hosted Custom Bots */}
      {subTab === 'policy' && overview && (
        <div className="space-y-5">
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'من يحق له استضافة بوت خاص على الموقع؟' : 'Custom Bot Hosting Eligibility'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={savingPolicy}
                onClick={() => void handleUpdateAccessPolicy('pro_only')}
                className={`p-4 rounded-xl border text-start transition-colors ${
                  overview.platformSettings.customBotAccess === 'pro_only'
                    ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-white'
                    : 'bg-[#08070F] border-purple-950/70 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold">
                  {lang === 'ar' ? 'للسيرفرات ذات عضوية Zyro Pro والأونر فقط' : 'Zyro Pro Servers & Site Owner Only'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {lang === 'ar'
                    ? 'يتطلب امتلاك سيرفر مفعّل عليه Zyro Pro من مالك الموقع أو حساب المالك 00.c0.'
                    : 'Requires at least one Zyro Pro server granted by the site owner or Site Owner account.'}
                </div>
              </button>

              <button
                type="button"
                disabled={savingPolicy}
                onClick={() => void handleUpdateAccessPolicy('all')}
                className={`p-4 rounded-xl border text-start transition-colors ${
                  overview.platformSettings.customBotAccess === 'all'
                    ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-white'
                    : 'bg-[#08070F] border-purple-950/70 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold">
                  {lang === 'ar' ? 'متاح لجميع المستخدمين' : 'Open to All Logged-In Users'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {lang === 'ar'
                    ? 'أي مستخدم يدخل الموقع يقدر يربط توكن بوته الخاص ويستضيفه.'
                    : 'Any authenticated Discord user can host their custom bot.'}
                </div>
              </button>
            </div>
          </div>

          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-white">
                {lang === 'ar' ? 'جميع البوتات الخاصة المستضافة' : 'All Hosted Custom Bots'}
              </h3>
              <button
                type="button"
                onClick={onOpenCustomBotsTab}
                className="px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold"
              >
                {lang === 'ar' ? 'فتح مدير البوت الخاص' : 'Open Custom Bot Manager'}
              </button>
            </div>

            {overview.customBots.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                {lang === 'ar' ? 'لا توجد بوتات خاصة مستضافة حتى الآن.' : 'No custom bots hosted yet.'}
              </p>
            ) : (
              <div className="divide-y divide-purple-950/50">
                {overview.customBots.map((cb) => (
                  <div key={cb.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {cb.avatarUrl ? (
                        <img
                          src={cb.avatarUrl}
                          alt={cb.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-purple-950 flex items-center justify-center text-xs font-bold text-purple-200">
                          {cb.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="text-xs font-semibold text-white">{cb.botTag || cb.name}</div>
                        <div className="text-[11px] text-slate-400">
                          @{cb.ownerUsername} · {cb.guildCount} {lang === 'ar' ? 'سيرفر' : 'servers'} ·{' '}
                          {cb.presence.storyText || cb.presence.status}
                        </div>
                      </div>
                    </div>
                    <span className={`text-[11px] font-semibold ${cb.connected ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {cb.connected ? (lang === 'ar' ? 'متصل' : 'Online') : lang === 'ar' ? 'متوقف' : 'Offline'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
