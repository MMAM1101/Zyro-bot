import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Coins,
  Eye,
  Gift,
  History,
  ImagePlus,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CreditTransactionRecord,
  CreditsSettings,
  GuildConfig,
  GuildResources,
  Language,
  MemberEconomyRecord,
  ToastNotice,
} from '../types';
import { createDefaultCreditsSettings } from '../lib/defaults';

interface CreditsViewProps {
  lang: Language;
  guildId: string;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onUploadBanner: (file: File) => Promise<string | null>;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onToast: (type: ToastNotice['type'], text: string) => void;
}

export function CreditsView({
  lang,
  guildId,
  config,
  resources,
  onChangeConfig,
  onUploadBanner,
  apiFetch,
  onToast,
}: CreditsViewProps) {
  const isAr = lang === 'ar';

  const [members, setMembers] = useState<MemberEconomyRecord[]>([]);
  const [transactions, setTransactions] = useState<CreditTransactionRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Card preview & background upload
  const [uploadingBg, setUploadingBg] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const credits: CreditsSettings = {
    ...createDefaultCreditsSettings(),
    ...(config.credits || {}),
  };

  const adminRoleIds = credits.adminRoleIds || [];
  const selectableRoles = useMemo(() => resources.roles.filter((r) => !r.managed), [resources.roles]);

  const updateCredits = (patch: Partial<CreditsSettings>) => {
    onChangeConfig({ credits: { ...credits, ...patch } });
  };

  const toggleAdminRole = (roleId: string) => {
    if (adminRoleIds.includes(roleId)) {
      updateCredits({ adminRoleIds: adminRoleIds.filter((id) => id !== roleId) });
    } else if (adminRoleIds.length < 30) {
      updateCredits({ adminRoleIds: [...adminRoleIds, roleId] });
    }
  };

  const fetchOverview = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await apiFetch(`/api/discord/guilds/${guildId}/economy/overview`);
      if (res.ok) {
        const data = (await res.json()) as {
          members?: MemberEconomyRecord[];
          transactions?: CreditTransactionRecord[];
        };
        setMembers(Array.isArray(data.members) ? data.members : []);
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingData(false);
    }
  }, [apiFetch, guildId]);

  const loadCardPreview = useCallback(async () => {
    setLoadingPreview(true);
    try {
      const params = new URLSearchParams();
      if (credits.cardThemeColor) params.set('color', credits.cardThemeColor);
      if (credits.currencyName) params.set('currency', credits.currencyName);
      const res = await apiFetch(
        `/api/discord/guilds/${guildId}/economy/preview-card?${params.toString()}`
      );
      if (!res.ok) return;
      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      setPreviewSrc((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch {
      // ignore preview errors
    } finally {
      setLoadingPreview(false);
    }
  }, [apiFetch, credits.cardThemeColor, credits.currencyName, guildId]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    void loadCardPreview();
  }, [guildId]); // initial load; manual refresh button updates live theme/background

  useEffect(() => {
    return () => {
      setPreviewSrc((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

  const richestMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...members]
      .sort((a, b) => b.credits - a.credits || b.level - a.level)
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
    const totalCirculation = members.reduce((sum, m) => sum + (m.credits || 0), 0);
    const holders = members.filter((m) => m.credits > 0).length;
    return {
      totalCirculation,
      holders,
      txCount: transactions.length,
    };
  }, [members, transactions.length]);

  const handleUploadCardBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    try {
      const url = await onUploadBanner(file);
      if (url) {
        updateCredits({ cardBackgroundUrl: url });
        onToast(
          'info',
          isAr
            ? 'احفظ التغييرات بالأسفل ثم حدث المعاينة لتطبيق الخلفية الجديدة على البطاقة.'
            : 'Save settings below and refresh preview to render the new card background.'
        );
      }
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const formatTxTypeLabel = (type: CreditTransactionRecord['type']) => {
    switch (type) {
      case 'admin_add':
        return isAr ? 'منح إداري' : 'Admin Grant';
      case 'admin_remove':
        return isAr ? 'خصم إداري' : 'Admin Deduct';
      case 'admin_set':
        return isAr ? 'تعيين رصيد' : 'Balance Set';
      case 'transfer':
        return isAr ? 'تحويل بين الأعضاء' : 'Member Transfer';
      case 'daily':
        return isAr ? 'مكافأة يومية' : 'Daily Bonus';
      case 'reset_member':
        return isAr ? 'تصفير عضو' : 'Member Reset';
      case 'reset_all':
        return isAr ? 'تصفير السيرفر' : 'Server Reset';
      default:
        return type;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Master Toggle */}
      <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-[#A78BFA]" />
            <h2 className="text-base font-bold text-white">
              {isAr ? 'الأرصدة والتحويلات وبطاقة العضو' : 'Server Credits, Transfers & Profile Card'}
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            {isAr
              ? 'إضافة الأرصدة وخصمها والتحويل والتصفير تتم حصرياً عبر أوامر الديسكورد (نصية أو سلاش)، مع عرض السجل والبطاقة هنا.'
              : 'Adding, deducting, transferring, and resetting credits are executed directly inside Discord via commands.'}
          </p>
        </div>

        <label className="inline-flex items-center gap-3 cursor-pointer shrink-0 select-none">
          <span className="text-xs font-medium text-slate-300">
            {credits.enabled ? (isAr ? 'مفعّل' : 'Enabled') : isAr ? 'معطّل' : 'Disabled'}
          </span>
          <input
            type="checkbox"
            checked={credits.enabled}
            onChange={(e) => updateCredits({ enabled: e.target.checked })}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-[#08070F] border border-purple-900 rounded-full peer peer-checked:bg-[#7C3AED] relative transition-colors after:content-[''] after:absolute after:top-0.5 after:start-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5" />
        </label>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'إجمالي الأرصدة المتداولة' : 'Total Credits in Circulation'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.totalCirculation.toLocaleString('en-US')}{' '}
            <span className="text-xs font-normal text-[#A78BFA]">{credits.currencyName}</span>
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'أعضاء يملكون رصيداً' : 'Credit Holders'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.holders.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{isAr ? 'العمليات المسجلة' : 'Recorded Transactions'}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.txCount.toLocaleString('en-US')}
          </div>
        </div>
      </div>

      {/* Section 1: Discord-Only Credit Admin Commands Configuration */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-purple-950/60 pb-4">
          <Terminal className="w-5 h-5 text-[#A78BFA] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-white">
              {isAr ? 'أوامر إدارة الأرصدة في الديسكورد (للإدارة فقط)' : 'Discord Admin Credit Commands'}
            </h3>
            <p className="text-xs text-slate-400">
              {isAr
                ? 'جميع عمليات إضافة الرصيد، الخصم، التصفير، والتحويل تتم من داخل شات الديسكورد أو أوامر السلاش.'
                : 'All credit grants, deductions, resets, and transfers happen directly in Discord chat or slash commands.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'أمر إضافة رصيد لعضو' : 'Admin Add Command Trigger'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={credits.adminAddCommandTrigger || '-اعطاء'}
              onChange={(e) => updateCredits({ adminAddCommandTrigger: e.target.value })}
              placeholder="-اعطاء"
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono text-slate-100 outline-none"
            />
            <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
              {`${credits.adminAddCommandTrigger || '-اعطاء'} @user 100 | /credits-add`}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'أمر خصم رصيد من عضو' : 'Admin Deduct Command Trigger'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={credits.adminRemoveCommandTrigger || '-خصم'}
              onChange={(e) => updateCredits({ adminRemoveCommandTrigger: e.target.value })}
              placeholder="-خصم"
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono text-slate-100 outline-none"
            />
            <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
              {`${credits.adminRemoveCommandTrigger || '-خصم'} @user 50 | /credits-remove`}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'أمر تصفير رصيد عضو أو السيرفر' : 'Admin Reset Command Trigger'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={credits.adminResetCommandTrigger || '-تصفير_رصيد'}
              onChange={(e) => updateCredits({ adminResetCommandTrigger: e.target.value })}
              placeholder="-تصفير_رصيد"
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono text-slate-100 outline-none"
            />
            <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
              {`${credits.adminResetCommandTrigger || '-تصفير_رصيد'} @user | الكل | /credits-reset`}
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-purple-950/50">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
            <span>
              {isAr
                ? 'رتب الإدارة المسموح لها بتنفيذ أوامر الأرصدة في الديسكورد (بالإضافة إلى Administrator)'
                : 'Staff Roles Allowed to Execute Credit Admin Commands (Besides Administrator)'}
            </span>
          </div>
          {selectableRoles.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              {isAr ? 'لم يتم العثور على رتب في السيرفر بعد.' : 'No server roles loaded yet.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {selectableRoles.map((role) => {
                const active = adminRoleIds.includes(role.id);
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => toggleAdminRole(role.id)}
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
      </section>

      {/* Section 2: Custom Balance Command + Live Profile Card Preview */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {isAr ? 'أمر إظهار الرصيد وتصميم البطاقة (PNG)' : 'Custom Balance Command & Profile Card'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'خصص الأمر الذي يكتبه العضو بالشات (مثل -رصيدي) ليظهر له البوت بطاقة فيها صورته ويوزره ولفله ورصيده.'
                : 'Customize the chat command (e.g. -رصيدي) that replies with a rich card showing avatar, username, level, and balance.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'أمر كشف الرصيد المخصص' : 'Balance Command Trigger'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={credits.balanceCommandTrigger}
              onChange={(e) => updateCredits({ balanceCommandTrigger: e.target.value })}
              placeholder="-رصيدي"
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs font-mono text-slate-100 outline-none"
            />
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'يعمل مباشرة كما تكتبه (مثلاً -رصيدي أو رصيدي أو !credits) وكذلك /balance.'
                : 'Works directly as typed (plus /balance slash command).'}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'اسم العملة' : 'Currency Name'}
            </label>
            <input
              type="text"
              value={credits.currencyName}
              onChange={(e) => updateCredits({ currencyName: e.target.value })}
              placeholder={isAr ? 'كوينز' : 'Coins'}
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs text-slate-100 outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'روم سجل العمليات والمنح (Audit Log)' : 'Credits Audit Log Channel'}
            </label>
            <select
              value={credits.logChannelId}
              onChange={(e) => updateCredits({ logChannelId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 focus:border-[#7C3AED] rounded-lg text-xs text-slate-100 outline-none"
            >
              <option value="">{isAr ? 'بدون روم سجل' : 'No audit channel'}</option>
              {resources.textChannels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  # {ch.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-purple-950/50">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'لون تمييز البطاقة' : 'Card Theme Accent Color'}
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={credits.cardThemeColor || '#7C3AED'}
                onChange={(e) => updateCredits({ cardThemeColor: e.target.value })}
                className="w-10 h-10 rounded-lg bg-[#08070F] border border-purple-950/80 cursor-pointer p-1"
              />
              <input
                type="text"
                dir="ltr"
                value={credits.cardThemeColor || '#7C3AED'}
                onChange={(e) => updateCredits({ cardThemeColor: e.target.value })}
                className="flex-1 px-3.5 py-2.5 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono text-slate-100 outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">
              {isAr ? 'خلفية مخصصة لبطاقة الرصيد (اختياري)' : 'Custom Balance Card Background (Optional)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={credits.cardBackgroundUrl || ''}
                onChange={(e) => updateCredits({ cardBackgroundUrl: e.target.value })}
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
              {credits.cardBackgroundUrl && (
                <button
                  type="button"
                  onClick={() => updateCredits({ cardBackgroundUrl: '' })}
                  className="p-2.5 bg-[#08070F] border border-purple-950/80 hover:border-red-500/50 text-slate-400 hover:text-red-300 rounded-lg"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Rendered Card Preview */}
        <div className="bg-[#08070F] border border-purple-950/70 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <Eye className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{isAr ? 'معاينة البطاقة التي ستظهر للعضو بالديسكورد' : 'Live Discord Profile Card Preview'}</span>
            </div>
            <button
              type="button"
              disabled={loadingPreview}
              onClick={() => void loadCardPreview()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#12101E] border border-purple-950/80 hover:border-[#7C3AED] text-[11px] text-slate-200 rounded-md transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${loadingPreview ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث المعاينة' : 'Refresh Preview'}</span>
            </button>
          </div>
          {previewSrc ? (
            <img
              src={previewSrc}
              alt="Balance Card Preview"
              className="w-full max-w-2xl rounded-xl border border-purple-950/60 shadow-lg mx-auto block"
            />
          ) : (
            <div className="h-44 rounded-xl bg-[#12101E] border border-purple-950/50 flex items-center justify-center text-xs text-slate-500">
              {loadingPreview
                ? isAr
                  ? 'جاري توليد معاينة البطاقة...'
                  : 'Rendering preview...'
                : isAr
                  ? 'اضغط تحديث المعاينة لعرض البطاقة.'
                  : 'Click refresh to load preview.'}
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Member Transfers & Daily Bonus */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-white">
                {isAr ? 'نظام التحويل بين الأعضاء' : 'Member-to-Member Transfers'}
              </h3>
            </div>
            <input
              type="checkbox"
              checked={credits.transferEnabled}
              onChange={(e) => updateCredits({ transferEnabled: e.target.checked })}
              className="rounded border-purple-800 bg-[#08070F] text-[#7C3AED] w-4 h-4 cursor-pointer"
            />
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 block">
                {isAr ? 'أمر التحويل في الشات' : 'Transfer Command Trigger'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={credits.transferCommandTrigger}
                onChange={(e) => updateCredits({ transferCommandTrigger: e.target.value })}
                placeholder="-تحويل"
                className="w-full px-3.5 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono text-slate-100 outline-none"
              />
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? `الاستخدام: ${credits.transferCommandTrigger || '-تحويل'} @عضو 50 (أو /transfer)`
                  : `Usage: ${credits.transferCommandTrigger || '-transfer'} @user 50`}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300 block">
                  {isAr ? 'أقل مبلغ للتحويل' : 'Min Transfer Amount'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={credits.minTransferAmount}
                  onChange={(e) =>
                    updateCredits({ minTransferAmount: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full px-3.5 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-300 block">
                  {isAr ? 'ضريبة التحويل (%)' : 'Transfer Tax (%)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={credits.transferTaxPercent}
                  onChange={(e) =>
                    updateCredits({
                      transferTaxPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-white">
                {isAr ? 'المكافأة اليومية للأعضاء (ميزة إضافية)' : 'Daily Bonus Claim'}
              </h3>
            </div>
            <input
              type="checkbox"
              checked={credits.dailyBonusEnabled}
              onChange={(e) => updateCredits({ dailyBonusEnabled: e.target.checked })}
              className="rounded border-purple-800 bg-[#08070F] text-[#7C3AED] w-4 h-4 cursor-pointer"
            />
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 block">
                {isAr ? 'أمر استلام المكافأة اليومية' : 'Daily Command Trigger'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={credits.dailyCommandTrigger}
                onChange={(e) => updateCredits({ dailyCommandTrigger: e.target.value })}
                placeholder="-راتب"
                className="w-full px-3.5 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono text-slate-100 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 block">
                {isAr ? `قيمة المكافأة كل 24 ساعة (${credits.currencyName})` : `24h Reward (${credits.currencyName})`}
              </label>
              <input
                type="number"
                min={1}
                value={credits.dailyAmount}
                onChange={(e) =>
                  updateCredits({ dailyAmount: Math.max(1, Number(e.target.value) || 100) })
                }
                className="w-full px-3.5 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs font-mono tabular-nums text-slate-100 outline-none"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Section 4: Richest Members Leaderboard (Read-only view; all adjustments happen in Discord) */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white">
            {isAr ? 'قائمة أغنى الأعضاء في السيرفر' : 'Richest Members Leaderboard'}
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'بحث...' : 'Search...'}
                className="ps-8 pe-3 py-1.5 bg-[#08070F] border border-purple-950/80 rounded-lg text-xs text-slate-100 outline-none w-48"
              />
            </div>
            <button
              type="button"
              onClick={() => void fetchOverview()}
              disabled={loadingData}
              className="p-2 bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-slate-300 rounded-lg"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loadingData ? (
          <div className="space-y-2">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 rounded-lg bg-[#08070F] animate-pulse" />
            ))}
          </div>
        ) : richestMembers.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-purple-950/70 rounded-xl">
            {isAr
              ? `لا توجد أرصدة مسجلة بعد. استخدم أمر ${credits.adminAddCommandTrigger || '-اعطاء'} @عضو 100 داخل الديسكورد لمنح أول رصيد.`
              : `No member balances recorded yet. Run ${credits.adminAddCommandTrigger || '-اعطاء'} @member 100 or /credits-add in Discord.`}
          </div>
        ) : (
          <div className="overflow-x-auto border border-purple-950/70 rounded-xl">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#08070F] text-slate-400 border-b border-purple-950/70">
                <tr>
                  <th className="py-2.5 px-3 text-start font-medium">#</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'العضو' : 'Member'}</th>
                  <th className="py-2.5 px-3 text-start font-medium">{isAr ? 'اللفل' : 'Level'}</th>
                  <th className="py-2.5 px-3 text-end font-medium">{isAr ? 'الرصيد' : 'Balance'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-950/50 bg-[#0C0A16]">
                {richestMembers.slice(0, 50).map((m, idx) => (
                  <tr key={m.userId} className="hover:bg-purple-950/20 transition-colors">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">#{idx + 1}</td>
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
                          <div className="font-medium text-slate-100 truncate max-w-[160px]">{m.globalName}</div>
                          <div className="text-[11px] text-slate-500 font-mono truncate">@{m.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#A78BFA]">
                      Lv. {m.level}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums font-semibold text-amber-300">
                      {m.credits.toLocaleString('en-US')}{' '}
                      <span className="text-[11px] font-normal text-slate-400">{credits.currencyName}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 5: Recent Credits Transactions Log */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-semibold text-white">
          {isAr ? 'سجل حركات الأرصدة والتحويلات' : 'Recent Credits & Transfer Ledger'}
        </h3>

        {transactions.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            {isAr
              ? 'ستظهر هنا كل عمليات المنح الإداري والتحويلات والمكافآت اليومية والتصفير المنفذة من الديسكورد.'
              : 'Admin grants, member transfers, daily claims, and resets from Discord will appear here.'}
          </p>
        ) : (
          <div className="divide-y divide-purple-950/50">
            {transactions.slice(0, 25).map((tx) => (
              <div
                key={tx.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#A78BFA]">{formatTxTypeLabel(tx.type)}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-200">{tx.actorName}</span>
                    <span className="text-slate-500">→</span>
                    <span className="text-slate-200">{tx.targetName}</span>
                  </div>
                  {tx.reason && <div className="text-[11px] text-slate-400">{tx.reason}</div>}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      tx.type === 'admin_remove' || tx.type === 'reset_member' || tx.type === 'reset_all'
                        ? 'text-red-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {tx.type === 'admin_remove' ? '-' : tx.type === 'reset_member' || tx.type === 'reset_all' ? '' : '+'}
                    {tx.amount.toLocaleString('en-US')} {credits.currencyName}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    {new Date(tx.createdAt).toLocaleString([], {
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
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
