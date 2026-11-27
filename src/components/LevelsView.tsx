import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Hash,
  ImagePlus,
  MessageSquare,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  GuildConfig,
  GuildResources,
  Language,
  LevelRoleReward,
  LevelsSettings,
  MemberEconomyRecord,
  ToastNotice,
} from '../types';
import { createDefaultLevelsSettings } from '../lib/defaults';

interface LevelsViewProps {
  lang: Language;
  guildId: string;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onToast: (type: ToastNotice['type'], text: string) => void;
}

const LEVEL_TEMPLATE_TOKENS = [
  '{user}',
  '{level}',
  '{oldLevel}',
  '{xp}',
  '{voiceMinutes}',
  '{messages}',
  '{server}',
];

function xpRequiredForLevelLocal(level: number): number {
  const safe = Math.max(0, level);
  return 5 * safe * safe + 50 * safe + 100;
}

function levelFloorXpLocal(level: number): number {
  let total = 0;
  for (let l = 0; l < level; l += 1) {
    total += xpRequiredForLevelLocal(l);
  }
  return total;
}

export function LevelsView({
  lang,
  guildId,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
  apiFetch,
  onToast,
}: LevelsViewProps) {
  const isAr = lang === 'ar';
  const [members, setMembers] = useState<MemberEconomyRecord[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadingBg, setUploadingBg] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);
  const [confirmResetUserId, setConfirmResetUserId] = useState<string | null>(null);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);

  const [newRewardLevel, setNewRewardLevel] = useState<number>(5);
  const [newRewardRoleId, setNewRewardRoleId] = useState<string>('');

  const levels: LevelsSettings = {
    ...createDefaultLevelsSettings(),
    ...(config.levels || {}),
    ignoredChannelIds: Array.isArray(config.levels?.ignoredChannelIds) ? config.levels!.ignoredChannelIds : [],
    ignoredRoleIds: Array.isArray(config.levels?.ignoredRoleIds) ? config.levels!.ignoredRoleIds : [],
    roleRewards: Array.isArray(config.levels?.roleRewards) ? config.levels!.roleRewards : [],
  };

  const updateLevels = (patch: Partial<LevelsSettings>) => {
    onChangeConfig({ levels: { ...levels, ...patch } });
  };

  const fetchOverview = useCallback(async () => {
    setLoadingBoard(true);
    try {
      const res = await apiFetch(`/api/discord/guilds/${guildId}/economy/overview`);
      if (res.ok) {
        const data = (await res.json()) as { members?: MemberEconomyRecord[] };
        setMembers(Array.isArray(data.members) ? data.members : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingBoard(false);
    }
  }, [apiFetch, guildId]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const allChannels = useMemo(() => {
    const text = resources.textChannels || [];
    const voice = resources.voiceChannels || [];
    return [...text, ...voice];
  }, [resources.textChannels, resources.voiceChannels]);

  const selectableRoles = useMemo(
    () => (resources.roles || []).filter((r) => !r.managed && r.name !== '@everyone'),
    [resources.roles]
  );

  const sortedLeaderboard = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...members]
      .sort((a, b) => b.xp - a.xp || b.level - a.level)
      .filter((m) => {
        if (!q) return true;
        return (
          m.globalName.toLowerCase().includes(q) ||
          m.username.toLowerCase().includes(q) ||
          m.userId.includes(q)
        );
      });
  }, [members, searchQuery]);

  const stats = useMemo(() => {
    const activeMembers = members.filter((m) => m.xp > 0).length;
    const totalMsgs = members.reduce((acc, m) => acc + (m.totalMessages || 0), 0);
    const totalVoice = members.reduce((acc, m) => acc + (m.voiceMinutes || 0), 0);
    const topLevel = members.reduce((acc, m) => Math.max(acc, m.level || 0), 0);
    return { activeMembers, totalMsgs, totalVoice, topLevel };
  }, [members]);

  const insertTemplateToken = (token: string) => {
    const current = levels.levelUpMessage || '';
    const next = current ? `${current} ${token}` : token;
    updateLevels({ levelUpMessage: next });
  };

  const toggleIgnoredChannel = (channelId: string) => {
    const exists = levels.ignoredChannelIds.includes(channelId);
    updateLevels({
      ignoredChannelIds: exists
        ? levels.ignoredChannelIds.filter((id) => id !== channelId)
        : [...levels.ignoredChannelIds, channelId],
    });
  };

  const toggleIgnoredRole = (roleId: string) => {
    const exists = levels.ignoredRoleIds.includes(roleId);
    updateLevels({
      ignoredRoleIds: exists
        ? levels.ignoredRoleIds.filter((id) => id !== roleId)
        : [...levels.ignoredRoleIds, roleId],
    });
  };

  const handleAddRoleReward = () => {
    const targetLevel = Math.max(1, Math.min(500, Math.floor(Number(newRewardLevel) || 1)));
    if (!newRewardRoleId) {
      onToast('warning', isAr ? 'اختر رتبة المكافأة أولاً' : 'Select a reward role first');
      return;
    }
    const filtered = levels.roleRewards.filter(
      (r) => r.level !== targetLevel && r.roleId !== newRewardRoleId
    );
    const nextReward: LevelRoleReward = {
      id: `lr_${Date.now()}`,
      level: targetLevel,
      roleId: newRewardRoleId,
    };
    const nextList = [...filtered, nextReward].sort((a, b) => a.level - b.level);
    updateLevels({ roleRewards: nextList });
    setNewRewardRoleId('');
  };

  const handleRemoveRoleReward = (id: string) => {
    updateLevels({ roleRewards: levels.roleRewards.filter((r) => r.id !== id) });
  };

  const handleUploadCardBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    try {
      const url = await onUploadBanner(file);
      if (url) updateLevels({ cardBackgroundUrl: url });
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleResetMemberXp = async (userId: string) => {
    setResettingUserId(userId);
    try {
      const res = await apiFetch(`/api/discord/guilds/${guildId}/economy/levels/reset`, {
        method: 'POST',
        body: JSON.stringify({ targetUserId: userId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        onToast('error', err.error || (isAr ? 'تعذر تصفير مستوى العضو' : 'Failed to reset member XP'));
        return;
      }
      setConfirmResetUserId(null);
      onToast('success', isAr ? 'تم تصفير مستوى ونقاط العضو' : 'Member level & XP reset');
      await fetchOverview();
    } finally {
      setResettingUserId(null);
    }
  };

  const handleResetAllLevels = async () => {
    setResettingAll(true);
    try {
      const res = await apiFetch(`/api/discord/guilds/${guildId}/economy/levels/reset`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        onToast('error', err.error || (isAr ? 'تعذر تصفير مستويات السيرفر' : 'Failed to reset all levels'));
        return;
      }
      setConfirmResetAll(false);
      onToast('success', isAr ? 'تم تصفير جميع المستويات والـ XP في السيرفر' : 'All server levels & XP reset');
      await fetchOverview();
    } finally {
      setResettingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Master Toggle */}
      <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-[#A78BFA]" />
            <h2 className="text-base font-bold text-white">
              {isAr ? 'نظام اللفلات والتفاعل الصوتي والكتابي' : 'Levels, Text & Voice Activity'}
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            {isAr
              ? 'تتبع تلقائي للرسائل والدقائق الصوتية، مع إرسال منشن تهنئة بروم مخصص عند كل ترقية لفل ومنح رتب تلقائية.'
              : 'Track message & voice activity automatically, announce level-ups in a dedicated channel with @mentions, and award roles.'}
          </p>
        </div>

        <label className="inline-flex items-center gap-3 cursor-pointer shrink-0 select-none">
          <span className="text-xs font-medium text-slate-300">
            {levels.enabled ? (isAr ? 'مفعّل' : 'Enabled') : isAr ? 'معطّل' : 'Disabled'}
          </span>
          <input
            type="checkbox"
            checked={levels.enabled}
            onChange={(e) => updateLevels({ enabled: e.target.checked })}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-[#08070F] border border-purple-900 rounded-full peer peer-checked:bg-[#7C3AED] relative transition-colors after:content-[''] after:absolute after:top-0.5 after:start-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5" />
        </label>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'الأعضاء المتفاعلون' : 'Active Members'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.activeMembers.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'إجمالي الرسائل المحتسبة' : 'Tracked Messages'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.totalMsgs.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Mic className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'دقائق التفاعل الصوتي' : 'Voice Minutes'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.totalVoice.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'أعلى لفل بالسيرفر' : 'Highest Server Level'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            Lv. {stats.topLevel}
          </div>
        </div>
      </div>

      {/* Section 1: Level-Up Notification Channel & Message */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {isAr ? 'روم إشعارات زيادة اللفل والمنشن' : 'Level-Up Notification Channel & Mention'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'كل ما ارتفع لفل عضو بالتفاعل الصوتي أو الكتابي، البوت بيمنشنه تلقائياً في هذا الروم.'
                : 'Whenever a member levels up via text or voice, the bot mentions them in this channel.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'روم تنبيه زيادة اللفل' : 'Level-Up Notification Channel'}
            </label>
            <select
              value={levels.levelUpChannelId}
              onChange={(e) => updateLevels({ levelUpChannelId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs text-slate-100 outline-none"
            >
              <option value="">
                {isAr ? 'إرسال التنبيه في نفس روم التفاعل (أو معطّل للصوت)' : 'Same channel as activity (default)'}
              </option>
              {resources.textChannels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  # {ch.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'يفضّل اختيار روم مخصص للتنبيهات حتى تصل تنبيهات الفويس والشات في مكان واحد.'
                : 'Recommended: select a dedicated channel so both text and voice level-ups post there.'}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'أمر عرض اللفل والبطاقة في الشات' : 'Custom Rank Command Trigger'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={levels.rankCommandTrigger}
              onChange={(e) => updateLevels({ rankCommandTrigger: e.target.value })}
              placeholder="-لفل"
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono text-slate-100 outline-none"
            />
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'مثال: -لفل أو !rank أو لفل (يعمل أيضاً /leaderboard).'
                : 'Example: -rank or !level (works directly with or without prefix).'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-300">
              {isAr ? 'رسالة التنبيه عند ارتفاع اللفل' : 'Level-Up Mention Message'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LEVEL_TEMPLATE_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => insertTemplateToken(tok)}
                  className="px-2 py-0.5 text-[11px] font-mono bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-[#A78BFA] rounded transition-colors"
                >
                  {tok}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={2}
            value={levels.levelUpMessage}
            onChange={(e) => updateLevels({ levelUpMessage: e.target.value })}
            className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs text-slate-100 outline-none resize-none"
          />
        </div>
      </section>

      {/* Section 2: Text & Voice XP Rates + Card Style */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
        <h3 className="text-sm font-semibold text-white">
          {isAr ? 'معدلات كسب الخبرة (XP) وتصميم بطاقة اللفل' : 'Text & Voice XP Rates & Card Theme'}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'نقاط XP لكل رسالة' : 'XP Per Message'}
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={levels.xpPerMessage}
              onChange={(e) =>
                updateLevels({ xpPerMessage: Math.max(0, Math.min(500, Number(e.target.value) || 0)) })
              }
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'الفاصل بين الرسائل بالثواني (0 = احتساب كل رسالة)' : 'Message Cooldown (0 = count all spam)'}
            </label>
            <input
              type="number"
              min={0}
              max={600}
              value={levels.messageCooldownSeconds}
              onChange={(e) =>
                updateLevels({
                  messageCooldownSeconds: Math.max(0, Math.min(600, Number(e.target.value || 0))),
                })
              }
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'نقاط XP لكل دقيقة في الفويس' : 'XP Per Voice Minute'}
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={levels.xpPerVoiceMinute}
              onChange={(e) =>
                updateLevels({
                  xpPerVoiceMinute: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                })
              }
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-purple-950/50">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'لون تمييز بطاقة اللفل والإشعار' : 'Level Card & Embed Accent Color'}
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={levels.cardAccentColor || '#7C3AED'}
                onChange={(e) => updateLevels({ cardAccentColor: e.target.value })}
                className="w-10 h-10 rounded-lg bg-[#08070F] border border-purple-950/80 cursor-pointer p-1"
              />
              <input
                type="text"
                dir="ltr"
                value={levels.cardAccentColor || '#7C3AED'}
                onChange={(e) => updateLevels({ cardAccentColor: e.target.value })}
                className="flex-1 px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono text-slate-100 outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'صورة خلفية مخصصة لبطاقة اللفل (اختياري)' : 'Custom Rank Card Background (Optional)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={levels.cardBackgroundUrl || ''}
                onChange={(e) => updateLevels({ cardBackgroundUrl: e.target.value })}
                placeholder="https://..."
                className="flex-1 px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono text-slate-100 outline-none"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-[#161229] hover:bg-purple-950/60 border border-purple-900/70 rounded-lg text-xs text-slate-200 cursor-pointer whitespace-nowrap shrink-0">
                <ImagePlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>{uploadingBg ? (isAr ? 'جاري الرفع...' : 'Uploading...') : isAr ? 'رفع صورة' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCardBg}
                  disabled={uploadingBg}
                  className="hidden"
                />
              </label>
              {levels.cardBackgroundUrl && (
                <button
                  type="button"
                  onClick={() => updateLevels({ cardBackgroundUrl: '' })}
                  className="p-2.5 bg-[#08070F] border border-purple-950/80 hover:border-red-500/50 text-slate-400 hover:text-red-300 rounded-lg"
                  title={isAr ? 'إزالة الخلفية' : 'Clear background'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Automatic Role Rewards on Level-Up */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-white">
                {isAr ? 'مكافآت الرتب التلقائية عند الوصول لفل معين' : 'Automatic Level Role Rewards'}
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'امنح العضو رتبة محددة تلقائياً فور وصوله إلى المستوى المطلوب.'
                : 'Automatically assign Discord roles when members reach target levels.'}
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={levels.stackRoleRewards}
              onChange={(e) => updateLevels({ stackRoleRewards: e.target.checked })}
              className="rounded border-purple-800 bg-[#08070F] text-[#7C3AED]"
            />
            <span>{isAr ? 'الاحتفاظ بالرتب السابقة عند الترقية' : 'Stack previous level roles'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-3 space-y-1.5">
            <label className="text-[11px] text-slate-400 block">{isAr ? 'المستوى المطلوب' : 'Target Level'}</label>
            <input
              type="number"
              min={1}
              max={500}
              value={newRewardLevel}
              onChange={(e) => setNewRewardLevel(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
            />
          </div>
          <div className="sm:col-span-6 space-y-1.5">
            <label className="text-[11px] text-slate-400 block">{isAr ? 'الرتبة الممنوحة' : 'Discord Role'}</label>
            <select
              value={newRewardRoleId}
              onChange={(e) => setNewRewardRoleId(e.target.value)}
              className="w-full px-3 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs text-slate-100 outline-none"
            >
              <option value="">{isAr ? 'اختر الرتبة...' : 'Choose role...'}</option>
              {selectableRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  @{r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={handleAddRoleReward}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة مكافأة' : 'Add Reward'}</span>
            </button>
          </div>
        </div>

        {levels.roleRewards.length === 0 ? (
          <div className="text-xs text-slate-500 py-3 border border-dashed border-purple-950/70 rounded-lg text-center">
            {isAr
              ? 'لا توجد مكافآت رتب مضافة حالياً. يمكنك إضافة رتبة لمستوى 5 أو 10 مثلاً.'
              : 'No level role rewards configured yet.'}
          </div>
        ) : (
          <div className="divide-y divide-purple-950/60 border border-purple-950/70 rounded-lg overflow-hidden">
            {levels.roleRewards.map((rw) => {
              const roleObj = resources.roles.find((r) => r.id === rw.roleId);
              return (
                <div
                  key={rw.id}
                  className="px-4 py-2.5 bg-[#0A0814] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums font-semibold text-[#A78BFA] shrink-0">
                      Lv. {rw.level}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-200 truncate">
                      @{roleObj?.name || rw.roleId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveRoleReward(rw.id)}
                    className="p-1.5 text-slate-400 hover:text-red-400 rounded-md hover:bg-red-950/30 transition-colors shrink-0"
                    title={isAr ? 'حذف' : 'Remove'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 4: Ignored Channels & Roles */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-semibold text-white">
          {isAr ? 'الرومات والرتب المستثناة من احتساب الـ XP' : 'Ignored Channels & Roles'}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{isAr ? 'رومات لا يُحتسب فيها XP' : 'Ignored Channels'}</span>
            </label>
            <div className="max-h-40 overflow-y-auto bg-[#08070F] border border-purple-950/80 rounded-lg p-2 space-y-1">
              {allChannels.length === 0 ? (
                <div className="text-xs text-slate-500 p-2">
                  {isAr ? 'لا توجد رومات متاحة' : 'No channels available'}
                </div>
              ) : (
                allChannels.map((ch) => {
                  const checked = levels.ignoredChannelIds.includes(ch.id);
                  return (
                    <label
                      key={ch.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-purple-950/30 text-xs text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIgnoredChannel(ch.id)}
                        className="rounded border-purple-800 bg-[#08070F] text-[#7C3AED]"
                      />
                      <span className="truncate">
                        {ch.type === 2 ? '🔊' : '#'} {ch.name}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{isAr ? 'رتب لا تكتسب XP' : 'Ignored Roles'}</span>
            </label>
            <div className="max-h-40 overflow-y-auto bg-[#08070F] border border-purple-950/80 rounded-lg p-2 space-y-1">
              {selectableRoles.length === 0 ? (
                <div className="text-xs text-slate-500 p-2">
                  {isAr ? 'لا توجد رتب متاحة' : 'No roles available'}
                </div>
              ) : (
                selectableRoles.map((r) => {
                  const checked = levels.ignoredRoleIds.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-purple-950/30 text-xs text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIgnoredRole(r.id)}
                        className="rounded border-purple-800 bg-[#08070F] text-[#7C3AED]"
                      />
                      <span className="truncate">@{r.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Live XP Leaderboard + Admin Reset */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {isAr ? 'لوحة متصدري اللفلات والنشاط' : 'Server XP & Activity Leaderboard'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'عرض ترتيب الأعضاء حسب نقاط الخبرة، مع إمكانية تصفير عضو محدد أو جميع السيرفر.'
                : 'Live member rankings by total XP with single-member or full-server reset.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'بحث باسم العضو أو ID...' : 'Search member or ID...'}
                className="ps-8 pe-3 py-2 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs text-slate-100 outline-none w-52"
              />
            </div>

            <button
              type="button"
              onClick={() => void fetchOverview()}
              disabled={loadingBoard}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-xs text-slate-200 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingBoard ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>

            {!confirmResetAll ? (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                disabled={members.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-950/40 hover:bg-red-950/70 border border-red-900/60 text-xs text-red-200 rounded-lg transition-colors disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'تصفير جميع اللفلات' : 'Reset All Levels'}</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 bg-red-950/60 border border-red-800 rounded-lg px-2.5 py-1.5">
                <span className="text-[11px] text-red-200">
                  {isAr ? 'تأكيد تصفير الكل؟' : 'Confirm reset all?'}
                </span>
                <button
                  type="button"
                  disabled={resettingAll}
                  onClick={() => void handleResetAllLevels()}
                  className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold rounded"
                >
                  {resettingAll ? '...' : isAr ? 'نعم' : 'Yes'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="px-2 py-0.5 bg-[#08070F] text-slate-300 text-[11px] rounded"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        </div>

        {loadingBoard ? (
          <div className="space-y-2 py-2">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 rounded-lg bg-[#08070F] animate-pulse border border-purple-950/40" />
            ))}
          </div>
        ) : sortedLeaderboard.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-purple-950/70 rounded-xl">
            {searchQuery
              ? isAr
                ? 'لا يوجد عضو مطابق لنتيجة البحث.'
                : 'No members match your search query.'
              : isAr
                ? 'سيظهر المتصدرون هنا تلقائياً فور بدء الأعضاء في الكتابة أو التواجد بالرومات الصوتية.'
                : 'Members will appear here automatically once they chat or join voice channels.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-purple-950/70 rounded-xl">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#08070F] text-slate-400 border-b border-purple-950/70">
                <tr>
                  <th className="py-2.5 px-3 text-start font-medium">#</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'العضو' : 'Member'}</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'المستوى' : 'Level'}</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'نقاط XP' : 'Total XP'}</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'الرسائل' : 'Messages'}</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'الصوتي' : 'Voice'}</th>
                  <th className="py-2.5 px-3 text-end font-medium">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-950/50 bg-[#0C0A16]">
                {sortedLeaderboard.slice(0, 50).map((m, idx) => {
                  const floor = levelFloorXpLocal(m.level);
                  const needed = xpRequiredForLevelLocal(m.level);
                  const pct = Math.max(0, Math.min(100, Math.round(((m.xp - floor) / needed) * 100)));
                  const confirmingThis = confirmResetUserId === m.userId;

                  return (
                    <tr key={m.userId} className="hover:bg-purple-950/20 transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {m.avatarUrl ? (
                            <img
                              src={m.avatarUrl}
                              alt={m.globalName}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-purple-950 flex items-center justify-center text-[11px] font-bold text-purple-200 shrink-0">
                              {m.globalName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-100 truncate max-w-[160px]">
                              {m.globalName}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate">
                              @{m.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="space-y-1 min-w-[90px]">
                          <span className="font-mono tabular-nums font-semibold text-[#A78BFA]">
                            Lv. {m.level}
                          </span>
                          <div className="w-20 h-1.5 bg-[#08070F] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#7C3AED] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-200">
                        {m.xp.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                        {m.totalMessages.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                        {m.voiceMinutes.toLocaleString('en-US')} {isAr ? 'د' : 'm'}
                      </td>
                      <td className="py-2.5 px-3 text-end">
                        {confirmingThis ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={resettingUserId === m.userId}
                              onClick={() => void handleResetMemberXp(m.userId)}
                              className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold rounded"
                            >
                              {resettingUserId === m.userId ? '...' : isAr ? 'تأكيد' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetUserId(null)}
                              className="px-2 py-1 bg-[#161229] text-slate-300 text-[11px] rounded"
                            >
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmResetUserId(m.userId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-slate-400 hover:text-red-300 bg-[#08070F] border border-purple-950/70 hover:border-red-900/60 rounded-md transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{isAr ? 'تصفير' : 'Reset'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
