import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  ExternalLink,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  BotPresenceConfig,
  HostedBotSummary,
  Language,
  ToastNotice,
} from '../types';
import { createDefaultBotPresence } from '../lib/defaults';
import { BotPresenceEditor } from './BotPresenceEditor';

interface CustomBotViewProps {
  lang: Language;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onToast: (type: ToastNotice['type'], text: string) => void;
  onUploadImage: (file: File) => Promise<string | null>;
}

export function CustomBotView({
  lang,
  apiFetch,
  onToast,
  onUploadImage,
}: CustomBotViewProps) {
  const [loading, setLoading] = useState(true);
  const [bots, setBots] = useState<HostedBotSummary[]>([]);
  const [canCreateBot, setCanCreateBot] = useState(false);
  const [customBotAccess, setCustomBotAccess] = useState<'pro_only' | 'all'>('pro_only');

  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [newToken, setNewToken] = useState('');
  const [newName, setNewName] = useState('');
  const [newAvatarUrl, setNewAvatarUrl] = useState('');
  const [newPresence, setNewPresence] = useState<BotPresenceConfig>(createDefaultBotPresence());
  const [creating, setCreating] = useState(false);

  // Selected bot edit state
  const [editToken, setEditToken] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editPresence, setEditPresence] = useState<BotPresenceConfig>(createDefaultBotPresence());
  const [savingBot, setSavingBot] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadBots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/custom-bots');
      if (res.ok) {
        const data = (await res.json()) as {
          bots: HostedBotSummary[];
          canCreateBot: boolean;
          customBotAccess: 'pro_only' | 'all';
        };
        setBots(data.bots || []);
        setCanCreateBot(Boolean(data.canCreateBot));
        setCustomBotAccess(data.customBotAccess || 'pro_only');
        if (data.bots?.length > 0 && !selectedBotId) {
          setSelectedBotId(data.bots[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedBotId]);

  useEffect(() => {
    void loadBots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedBot = bots.find((b) => b.id === selectedBotId) || null;

  useEffect(() => {
    if (selectedBot) {
      setEditToken('');
      setEditUsername(selectedBot.name || '');
      setEditAvatarUrl(selectedBot.avatarUrl || '');
      setEditPresence(selectedBot.presence || createDefaultBotPresence());
    }
  }, [selectedBot?.id, selectedBot?.updatedAt]);

  const handleCreateBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newToken.trim()) {
      onToast('warning', lang === 'ar' ? 'أدخل توكن البوت أولاً' : 'Enter bot token first');
      return;
    }
    setCreating(true);
    try {
      const res = await apiFetch('/api/custom-bots', {
        method: 'POST',
        body: JSON.stringify({
          token: newToken.trim(),
          name: newName.trim() || undefined,
          avatarUrl: newAvatarUrl.trim() || undefined,
          presence: newPresence,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        bot?: HostedBotSummary;
        warning?: string;
        error?: string;
      };
      if (!res.ok || !data.bot) {
        onToast('error', data.error || (lang === 'ar' ? 'تعذر إضافة البوت' : 'Failed to create bot'));
        return;
      }
      setBots((prev) => [data.bot!, ...prev]);
      setSelectedBotId(data.bot.id);
      setShowCreateForm(false);
      setNewToken('');
      setNewName('');
      setNewAvatarUrl('');
      setNewPresence(createDefaultBotPresence());
      onToast(
        data.warning ? 'warning' : 'success',
        data.warning || (lang === 'ar' ? 'تم استضافة وتشغيل بوتك الخاص بنجاح' : 'Custom bot hosted and started')
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSaveSelected = async () => {
    if (!selectedBot) return;
    setSavingBot(true);
    try {
      const payload: Record<string, unknown> = {
        presence: editPresence,
        username: editUsername.trim() || undefined,
        avatarUrl: editAvatarUrl.trim() || undefined,
      };
      if (editToken.trim()) {
        payload.token = editToken.trim();
      }
      const res = await apiFetch(`/api/custom-bots/${selectedBot.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        bot?: HostedBotSummary;
        warning?: string;
        error?: string;
      };
      if (!res.ok || !data.bot) {
        onToast('error', data.error || (lang === 'ar' ? 'تعذر تحديث البوت' : 'Failed to update bot'));
        return;
      }
      setBots((prev) => prev.map((b) => (b.id === data.bot!.id ? data.bot! : b)));
      setEditToken('');
      onToast(
        data.warning ? 'warning' : 'success',
        data.warning || (lang === 'ar' ? 'تم تحديث حالة البوت وهويته فوراً' : 'Bot status and identity updated live')
      );
    } finally {
      setSavingBot(false);
    }
  };

  const handleBotAction = async (botId: string, action: 'start' | 'stop' | 'restart') => {
    setActingId(botId);
    try {
      const res = await apiFetch(`/api/custom-bots/${botId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as { bot?: HostedBotSummary; error?: string };
      if (data.bot) {
        setBots((prev) => prev.map((b) => (b.id === data.bot!.id ? data.bot! : b)));
      }
      if (!res.ok) {
        onToast('error', data.error || 'Action failed');
        return;
      }
      onToast(
        'success',
        action === 'stop'
          ? lang === 'ar'
            ? 'تم إيقاف البوت'
            : 'Bot stopped'
          : lang === 'ar'
            ? 'تم تشغيل البوت بنجاح'
            : 'Bot started'
      );
    } finally {
      setActingId(null);
    }
  };

  const handleDeleteBot = async (botId: string) => {
    setActingId(botId);
    try {
      const res = await apiFetch(`/api/custom-bots/${botId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onToast('error', data.error || 'Delete failed');
        return;
      }
      setBots((prev) => prev.filter((b) => b.id !== botId));
      if (selectedBotId === botId) setSelectedBotId(null);
      setConfirmDeleteId(null);
      onToast('success', lang === 'ar' ? 'تم حذف البوت المستضاف' : 'Custom bot deleted');
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/40 flex items-center justify-center">
              <Bot className="w-5 h-5 text-[#A78BFA]" />
            </div>
            <h2 className="text-lg font-bold text-white">
              {lang === 'ar' ? 'استضافة بوتك الخاص (Custom Bot Hosting)' : 'Custom Bot Hosting'}
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            {lang === 'ar'
              ? 'أدخل توكن بوتك من ديسكورد وسيستضيفه الموقع ويشغّله بكامل أنظمة Zyro (التذاكر، الترحيب، الرومات المؤقتة، الألوان، الحماية، والأوامر)، مع تعديل حالة الاتصال والـ Story Text والاسم والصورة.'
              : 'Submit your Discord bot token to host it live with all Zyro systems, plus custom connection status, Story Text, username, and avatar.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadBots()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-xs text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#A78BFA] ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
          </button>

          {canCreateBot && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إضافة بوت جديد' : 'Host New Bot'}</span>
            </button>
          )}
        </div>
      </section>

      {!loading && !canCreateBot && bots.length === 0 && (
        <div className="bg-[#12101E] border border-amber-900/50 rounded-xl p-6 space-y-2">
          <div className="text-sm font-semibold text-amber-300">
            {lang === 'ar' ? 'الميزة تتطلب عضوية Zyro Pro' : 'Zyro Pro Required'}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {customBotAccess === 'pro_only'
              ? lang === 'ar'
                ? 'استضافة بوتك الخاص مفعّلة حالياً لأصحاب عضوية Zyro Pro الممنوحة من مالك الموقع.'
                : 'Custom bot hosting currently requires an active Zyro Pro membership granted by the site owner.'
              : lang === 'ar'
                ? 'غير متاح حالياً.'
                : 'Currently unavailable.'}
          </p>
        </div>
      )}

      {/* Create New Hosted Bot Form */}
      {showCreateForm && canCreateBot && (
        <form
          onSubmit={(e) => void handleCreateBot(e)}
          className="bg-[#12101E] border border-[#7C3AED]/50 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-purple-950/60 pb-3">
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'إضافة واستضافة بوت جديد' : 'Add & Host New Bot'}
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <KeyRound className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{lang === 'ar' ? 'توكن البوت (Bot Token)' : 'Discord Bot Token'}</span>
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={newToken}
              onChange={(e) => setNewToken(e.target.value)}
              placeholder="MT..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
            />
            <p className="text-[11px] text-slate-500">
              {lang === 'ar'
                ? 'يُحفظ التوكن مشفراً على الخادم (AES-256) ولا يظهر لأي شخص. فعّل Message Content و Server Members Intents في بوابة ديسكورد.'
                : 'Token is encrypted server-side (AES-256). Enable Message Content & Server Members intents in Discord Developer Portal.'}
            </p>
          </div>

          <BotPresenceEditor
            lang={lang}
            presence={newPresence}
            onChangePresence={setNewPresence}
            username={newName}
            onChangeUsername={setNewName}
            avatarUrl={newAvatarUrl}
            onChangeAvatarUrl={setNewAvatarUrl}
            onUploadImage={onUploadImage}
          />

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{creating ? (lang === 'ar' ? 'جاري التحقق والتشغيل...' : 'Starting...') : lang === 'ar' ? 'استضافة وتشغيل البوت' : 'Host & Start Bot'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Hosted Bots List + Selected Bot Editor */}
      {bots.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Bots Sidebar List */}
          <div className="lg:col-span-4 space-y-3">
            {bots.map((bot) => {
              const isSelected = bot.id === selectedBot?.id;
              return (
                <div
                  key={bot.id}
                  onClick={() => setSelectedBotId(bot.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedBotId(bot.id);
                  }}
                  className={`cursor-pointer rounded-xl p-4 border transition-colors space-y-3 ${
                    isSelected
                      ? 'bg-[#191529] border-[#7C3AED]'
                      : 'bg-[#12101E] border-purple-950/70 hover:border-purple-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {bot.avatarUrl ? (
                        <img
                          src={bot.avatarUrl}
                          alt={bot.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-purple-800/60 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-purple-950 flex items-center justify-center font-bold text-purple-200 shrink-0">
                          {bot.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{bot.botTag || bot.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {bot.guildCount} {lang === 'ar' ? 'سيرفر' : 'servers'} · @{bot.ownerUsername}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        bot.connected ? 'text-emerald-400' : bot.enabled ? 'text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      {bot.connected
                        ? lang === 'ar'
                          ? 'متصل'
                          : 'Online'
                        : bot.enabled
                          ? lang === 'ar'
                            ? 'جاري الاتصال'
                            : 'Connecting'
                          : lang === 'ar'
                            ? 'متوقف'
                            : 'Stopped'}
                    </span>
                  </div>

                  {bot.lastError && (
                    <div className="text-[11px] text-red-400 bg-red-950/30 border border-red-900/40 rounded-lg px-2.5 py-1.5">
                      {bot.lastError}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-purple-950/50">
                    <div className="flex items-center gap-1.5">
                      {bot.enabled ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleBotAction(bot.id, 'stop');
                          }}
                          disabled={actingId === bot.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#08070F] border border-purple-950/80 hover:border-red-700 text-[11px] text-slate-300"
                        >
                          <Square className="w-3 h-3 text-red-400" />
                          <span>{lang === 'ar' ? 'إيقاف' : 'Stop'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleBotAction(bot.id, 'start');
                          }}
                          disabled={actingId === bot.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#08070F] border border-purple-950/80 hover:border-emerald-700 text-[11px] text-slate-300"
                        >
                          <Play className="w-3 h-3 text-emerald-400" />
                          <span>{lang === 'ar' ? 'تشغيل' : 'Start'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleBotAction(bot.id, 'restart');
                        }}
                        disabled={actingId === bot.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-[11px] text-slate-300"
                      >
                        <RefreshCw className="w-3 h-3 text-[#A78BFA]" />
                        <span>{lang === 'ar' ? 'إعادة تشغيل' : 'Restart'}</span>
                      </button>
                    </div>

                    {bot.inviteUrl && (
                      <a
                        href={bot.inviteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
                      >
                        <span>{lang === 'ar' ? 'دعوة' : 'Invite'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Bot Editor */}
          <div className="lg:col-span-8">
            {selectedBot ? (
              <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {lang === 'ar' ? `تخصيص: ${selectedBot.botTag || selectedBot.name}` : `Customize: ${selectedBot.botTag || selectedBot.name}`}
                    </h3>
                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                      Token: {selectedBot.tokenPreview || '••••'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {confirmDeleteId === selectedBot.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteBot(selectedBot.id)}
                          disabled={actingId === selectedBot.id}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                        >
                          {lang === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#08070F] text-xs text-slate-400"
                        >
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedBot.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#08070F] border border-purple-950/80 hover:border-red-700 text-xs text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'حذف البوت' : 'Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <BotPresenceEditor
                  lang={lang}
                  presence={editPresence}
                  onChangePresence={setEditPresence}
                  username={editUsername}
                  onChangeUsername={setEditUsername}
                  avatarUrl={editAvatarUrl}
                  onChangeAvatarUrl={setEditAvatarUrl}
                  onUploadImage={onUploadImage}
                  previewTag={selectedBot.botTag || selectedBot.name}
                />

                <div className="space-y-2 pt-2 border-t border-purple-950/60">
                  <label className="block text-xs font-semibold text-slate-300">
                    {lang === 'ar' ? 'تغيير توكن البوت (اختياري — اتركه فارغاً للإبقاء على الحالي)' : 'Replace Bot Token (Optional)'}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={editToken}
                    onChange={(e) => setEditToken(e.target.value)}
                    placeholder={selectedBot.tokenPreview || '••••••••'}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSaveSelected()}
                    disabled={savingBot}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {savingBot
                        ? lang === 'ar'
                          ? 'جاري التطبيق...'
                          : 'Saving...'
                        : lang === 'ar'
                          ? 'حفظ وتطبيق على البوت فوراً'
                          : 'Save & Apply Live'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-8 text-center text-xs text-slate-400">
                {lang === 'ar' ? 'اختر بوتاً من القائمة لتعديله.' : 'Select a hosted bot to customize.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
