import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, ChevronUp, Loader2, Plus, Save, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import type {
  AiCommandBatchResult,
  CommandRequiredPermission,
  CustomCommand,
  CustomCommandActionType,
  GuildConfig,
  GuildResources,
  Language,
  NameInputMode,
  SystemCommandOverride,
} from '../types';
import { AVAILABLE_SYSTEM_COMMANDS } from '../lib/defaults';
import { t } from '../i18n/translations';

interface CommandsViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  onGenerateAiCommand: (prompt: string) => Promise<{ batch?: AiCommandBatchResult; error?: string; cancelled?: boolean }>;
  onSaveConfig: () => Promise<void>;
  saving: boolean;
}

const ACTION_OPTIONS: Array<{ value: CustomCommandActionType; ar: string; en: string }> = [
  { value: 'reply_text', ar: 'رد بنص مباشر', en: 'Reply with Text' },
  { value: 'reply_embed', ar: 'رد داخل إمبيد (Embed)', en: 'Reply with Embed' },
  { value: 'dm_user', ar: 'إرسال رسالة بالخاص (DM)', en: 'Send Direct Message' },
  { value: 'give_role', ar: 'إعطاء رتبة', en: 'Give Role' },
  { value: 'remove_role', ar: 'سحب رتبة', en: 'Remove Role' },
  { value: 'toggle_role', ar: 'تبديل رتبة (إعطاء/سحب)', en: 'Toggle Role' },
  { value: 'create_role', ar: 'إنشاء رتبة جديدة (مع اختيار الاسم)', en: 'Create New Role' },
  { value: 'create_channel', ar: 'إنشاء روم جديد بصلاحيات مخصصة', en: 'Create New Channel' },
  { value: 'create_role_and_channel', ar: 'إنشاء رتبة + روم خاص لإكمال الطلب', en: 'Create Role + Private Channel' },
  { value: 'timeout_member', ar: 'إسكات عضو مؤقتاً', en: 'Timeout Member' },
  { value: 'kick_member', ar: 'طرد عضو', en: 'Kick Member' },
  { value: 'ban_member', ar: 'حظر عضو', en: 'Ban Member' },
  { value: 'clear_messages', ar: 'مسح رسائل الروم', en: 'Clear Messages' },
  { value: 'slowmode', ar: 'تفعيل السلو مود للروم', en: 'Set Channel Slowmode' },
  { value: 'lock_channel', ar: 'قفل الروم', en: 'Lock Channel' },
  { value: 'unlock_channel', ar: 'فتح الروم', en: 'Unlock Channel' },
  { value: 'announce_channel', ar: 'نشر إعلان في روم محدد', en: 'Announce in Channel' },
  { value: 'ai_reply', ar: 'رد ذكي ديناميكي بالذكاء الاصطناعي', en: 'Dynamic AI Reply' },
];

const PERM_OPTIONS: Array<{ value: CommandRequiredPermission; ar: string; en: string }> = [
  { value: 'none', ar: 'متاح للجميع', en: 'Everyone' },
  { value: 'manage_messages', ar: 'إدارة الرسائل (Manage Messages)', en: 'Manage Messages' },
  { value: 'moderate_members', ar: 'إدارة الأعضاء (Timeout)', en: 'Moderate Members' },
  { value: 'kick_members', ar: 'طرد الأعضاء (Kick)', en: 'Kick Members' },
  { value: 'ban_members', ar: 'حظر الأعضاء (Ban)', en: 'Ban Members' },
  { value: 'manage_roles', ar: 'إدارة الرتب (Manage Roles)', en: 'Manage Roles' },
  { value: 'manage_channels', ar: 'إدارة الرومات (Manage Channels)', en: 'Manage Channels' },
  { value: 'administrator', ar: 'أدمن فقط (Administrator)', en: 'Administrator' },
];

export function CommandsView({
  lang,
  config,
  resources,
  onChangeConfig,
  onGenerateAiCommand,
  onSaveConfig,
  saving,
}: CommandsViewProps) {
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [expandedSysCmd, setExpandedSysCmd] = useState<string | null>(null);
  const [expandedCustomId, setExpandedCustomId] = useState<string | null>(null);
  const aiSeqRef = useRef(0);

  const selectableRoles = useMemo(() => resources.roles.filter((r) => !r.managed), [resources.roles]);
  const customCommands = config.customCommands || [];
  const commandOverrides = config.commandOverrides || {};
  const prefix = config.prefix || '!';

  const toggleSystemCommand = (name: string) => {
    const exists = config.enabledCommands.includes(name);
    const next = exists
      ? config.enabledCommands.filter((c) => c !== name)
      : [...config.enabledCommands, name];
    onChangeConfig({ enabledCommands: next });
  };

  const updateSystemOverride = (cmdName: string, patch: Partial<SystemCommandOverride>) => {
    const current = commandOverrides[cmdName] || {};
    onChangeConfig({
      commandOverrides: {
        ...commandOverrides,
        [cmdName]: { ...current, ...patch },
      },
    });
  };

  const toggleSysAllowedRole = (cmdName: string, roleId: string) => {
    const current = commandOverrides[cmdName]?.allowedRoleIds || [];
    const next = current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId];
    updateSystemOverride(cmdName, { allowedRoleIds: next });
  };

  const handleGenerateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generating || !aiPrompt.trim()) return;
    const seq = ++aiSeqRef.current;
    setGenerating(true);
    setAiStatusMsg(null);
    try {
      const result = await onGenerateAiCommand(aiPrompt.trim());
      if (seq !== aiSeqRef.current || result.cancelled) {
        return;
      }
      if (result.error || !result.batch) {
        setAiStatusMsg({
          type: 'error',
          text:
            result.error ||
            (lang === 'ar' ? 'تعذر تنفيذ طلب الذكاء الاصطناعي.' : 'AI request failed.'),
        });
        return;
      }

      const batch = result.batch;

      if (batch.updatedConfig) {
        if (batch.createCustomCommands?.length === 1) {
          setExpandedCustomId(batch.createCustomCommands[0].id);
        }
        setAiPrompt('');
        setAiStatusMsg({
          type: 'success',
          text: batch.summary,
        });
        return;
      }

      const norm = (s: string) => s.trim().replace(/^[!/]+/, '').replace(/\s+/g, '_').toLowerCase();
      let nextCustom = [...customCommands];
      let nextEnabledSys = [...(config.enabledCommands || [])];
      const nextOverrides = { ...(config.commandOverrides || {}) };

      if (batch.deleteAllCustomCommands) {
        nextCustom = [];
      } else if (batch.deleteCustomCommandNames?.length) {
        const delSet = new Set(batch.deleteCustomCommandNames.map(norm));
        nextCustom = nextCustom.filter((c) => !delSet.has(norm(c.name)));
        nextEnabledSys = nextEnabledSys.filter((sysName) => {
          const ovName = nextOverrides[sysName]?.customName || '';
          return !delSet.has(norm(sysName)) && !(ovName && delSet.has(norm(ovName)));
        });
      }

      if (batch.updateCustomCommands?.length) {
        nextCustom = nextCustom.map((cmd) => {
          const hit = batch.updateCustomCommands.find((u) => norm(u.matchName) === norm(cmd.name));
          return hit ? { ...cmd, ...hit.patch } : cmd;
        });
      }

      if (batch.createCustomCommands?.length) {
        const existingNames = new Set(nextCustom.map((c) => norm(c.name)));
        const additions = batch.createCustomCommands.filter((c) => !existingNames.has(norm(c.name)));
        nextCustom = [...additions, ...nextCustom];
        if (additions.length === 1) {
          setExpandedCustomId(additions[0].id);
        }
      }

      if (batch.disableAllSystemCommands) {
        nextEnabledSys = [];
      } else if (batch.updateSystemCommands?.length) {
        for (const upd of batch.updateSystemCommands) {
          if (upd.enabled === true && !nextEnabledSys.includes(upd.sysName)) {
            nextEnabledSys.push(upd.sysName);
          } else if (upd.enabled === false) {
            nextEnabledSys = nextEnabledSys.filter((n) => n !== upd.sysName);
          }
          const prevOv = nextOverrides[upd.sysName] || {};
          nextOverrides[upd.sysName] = {
            ...prevOv,
            ...(upd.customName !== undefined ? { customName: upd.customName } : {}),
            ...(upd.customResponse !== undefined ? { customResponse: upd.customResponse } : {}),
            ...(upd.deleteInvocation !== undefined ? { deleteInvocation: upd.deleteInvocation } : {}),
          };
        }
      }

      const patch: Partial<GuildConfig> = {
        customCommands: nextCustom,
        enabledCommands: nextEnabledSys,
        commandOverrides: nextOverrides,
      };
      if (batch.newPrefix) {
        patch.prefix = batch.newPrefix;
      }

      onChangeConfig(patch);
      setAiPrompt('');
      setAiStatusMsg({
        type: 'success',
        text: batch.summary,
      });
    } finally {
      if (seq === aiSeqRef.current) {
        setGenerating(false);
      }
    }
  };

  const handleAddManualCommand = () => {
    const id = `cmd_${Date.now()}`;
    const blank: CustomCommand = {
      id,
      name: `custom_${customCommands.length + 1}`,
      description: lang === 'ar' ? 'أمر مخصص' : 'Custom command',
      enabled: true,
      actionType: 'reply_text',
      responseTemplate: lang === 'ar' ? 'أهلاً بك {user} في {server}!' : 'Welcome {user} to {server}!',
      embedColor: '#7C3AED',
      allowedRoleIds: [],
      requiredPermission: 'none',
      deleteInvocation: false,
      createdByAi: false,
    };
    onChangeConfig({ customCommands: [blank, ...customCommands] });
    setExpandedCustomId(id);
  };

  const updateCustomCommand = (id: string, patch: Partial<CustomCommand>) => {
    onChangeConfig({
      customCommands: customCommands.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const toggleCustomAllowedRole = (cmdId: string, roleId: string) => {
    const target = customCommands.find((c) => c.id === cmdId);
    if (!target) return;
    const current = target.allowedRoleIds || [];
    const next = current.includes(roleId) ? current.filter((r) => r !== roleId) : [...current, roleId];
    updateCustomCommand(cmdId, { allowedRoleIds: next });
  };

  const deleteCustomCommand = (id: string) => {
    onChangeConfig({
      customCommands: customCommands.filter((c) => c.id !== id),
    });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* 1. AI Batch Command Manager */}
      <section className="bg-[#12101E] border border-purple-900/70 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-purple-950/60 pb-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#A78BFA] shrink-0" />
              <h2 className="text-sm sm:text-base font-semibold text-white">{t(lang, 'aiCommandTitle')}</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{t(lang, 'aiCommandDesc')}</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSaveConfig()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? t(lang, 'saving') : t(lang, 'saveAndSyncBtn')}</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleGenerateAi(e)} aria-busy={generating} className="space-y-3">
          <textarea
            rows={2}
            value={aiPrompt}
            disabled={generating}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder={t(lang, 'aiCommandPlaceholder')}
            className="w-full bg-[#08070F] border border-purple-950/80 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
          />

          {generating && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg px-3.5 py-2.5 text-xs border bg-[#7C3AED]/10 border-[#7C3AED]/40 text-[#DDD6FE] flex items-center gap-2.5"
            >
              <Loader2 className="w-4 h-4 animate-spin text-[#A78BFA] shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'جاري تنفيذ الطلب وتحديث أوامر البوت في الديسكورد...'
                  : 'Applying your request and syncing commands with Discord...'}
              </span>
            </div>
          )}

          {aiStatusMsg && !generating && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                aiStatusMsg.type === 'error'
                  ? 'bg-red-950/40 border-red-800/70 text-red-200'
                  : 'bg-emerald-950/35 border-emerald-800/60 text-emerald-200'
              }`}
            >
              {aiStatusMsg.text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              {lang === 'ar'
                ? 'يتم تطبيق التعديلات وحفظها في البوت والديسكورد تلقائياً فور التنفيذ.'
                : 'Changes are applied, saved, and synced with Discord automatically.'}
            </span>
            <motion.button
              type="submit"
              whileHover={{ scale: !generating && aiPrompt.trim() ? 1.02 : 1 }}
              whileTap={{ scale: !generating && aiPrompt.trim() ? 0.98 : 1 }}
              disabled={generating || !aiPrompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{generating ? t(lang, 'aiGeneratingBtn') : t(lang, 'aiGenerateBtn')}</span>
            </motion.button>
          </div>
        </form>
      </section>

      {/* 2. Custom Commands List */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-950/60 pb-4">
          <h3 className="text-sm font-semibold text-white">{t(lang, 'customCommandsTitle')}</h3>
          <button
            type="button"
            onClick={handleAddManualCommand}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#08070F] border border-purple-800/70 hover:border-[#7C3AED] text-slate-200 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{t(lang, 'addManualCommandBtn')}</span>
          </button>
        </div>

        {customCommands.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">{t(lang, 'noCustomCommands')}</p>
        ) : (
          <div className="space-y-3">
            {customCommands.map((cmd) => {
              const isExpanded = expandedCustomId === cmd.id;
              const actionInfo = ACTION_OPTIONS.find((a) => a.value === cmd.actionType);
              return (
                <div
                  key={cmd.id}
                  className="bg-[#08070F] border border-purple-950/80 rounded-xl overflow-hidden"
                >
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-white" dir="ltr">
                          {prefix}
                          {cmd.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#A78BFA]" dir="ltr">
                          /{cmd.name.toLowerCase()}
                        </span>
                        {cmd.createdByAi && (
                          <span className="px-1.5 py-0.5 text-[10px] font-medium bg-[#7C3AED]/20 text-[#C4B5FD] rounded">
                            AI
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {cmd.description || (lang === 'ar' ? actionInfo?.ar : actionInfo?.en)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedCustomId(isExpanded ? null : cmd.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#12101E] border border-purple-900/70 hover:border-[#7C3AED] text-slate-200 rounded-md"
                      >
                        <SlidersHorizontal className="w-3 h-3 text-[#A78BFA]" />
                        <span>{t(lang, 'customizeBtn')}</span>
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                      <input
                        type="checkbox"
                        checked={cmd.enabled}
                        onChange={(e) => updateCustomCommand(cmd.id, { enabled: e.target.checked })}
                        className="w-4 h-4 accent-[#7C3AED] rounded"
                      />
                      <button
                        type="button"
                        onClick={() => deleteCustomCommand(cmd.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-purple-950/60 p-4 space-y-4 bg-[#0D0B18]">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'اسم الأمر (بدون !)' : 'Command Name'}
                          </label>
                          <input
                            type="text"
                            maxLength={32}
                            value={cmd.name}
                            onChange={(e) =>
                              updateCustomCommand(cmd.id, {
                                name: e.target.value.replace(/\s+/g, '_').replace(/^[!/]+/, ''),
                              })
                            }
                            dir="ltr"
                            className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'خاصية / نوع الأمر' : 'Command Action'}
                          </label>
                          <select
                            value={cmd.actionType}
                            onChange={(e) =>
                              updateCustomCommand(cmd.id, {
                                actionType: e.target.value as CustomCommandActionType,
                              })
                            }
                            className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                          >
                            {ACTION_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {lang === 'ar' ? opt.ar : opt.en}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'الصلاحية المطلوبة' : 'Required Permission'}
                          </label>
                          <select
                            value={cmd.requiredPermission}
                            onChange={(e) =>
                              updateCustomCommand(cmd.id, {
                                requiredPermission: e.target.value as CommandRequiredPermission,
                              })
                            }
                            className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                          >
                            {PERM_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {lang === 'ar' ? opt.ar : opt.en}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {(['give_role', 'remove_role', 'toggle_role'] as CustomCommandActionType[]).includes(
                        cmd.actionType
                      ) && (
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'الرتبة المستهدفة' : 'Target Role'}
                          </label>
                          <select
                            value={cmd.targetRoleId || ''}
                            onChange={(e) => updateCustomCommand(cmd.id, { targetRoleId: e.target.value })}
                            className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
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

                      {cmd.actionType === 'announce_channel' && (
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'روم النشر المستهدف' : 'Target Channel'}
                          </label>
                          <select
                            value={cmd.targetChannelId || ''}
                            onChange={(e) => updateCustomCommand(cmd.id, { targetChannelId: e.target.value })}
                            className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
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

                      {(cmd.actionType === 'reply_embed' || cmd.actionType === 'announce_channel') && (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div className="sm:col-span-3 space-y-1">
                            <label className="block text-[11px] text-slate-400">
                              {lang === 'ar' ? 'عنوان الإمبيد' : 'Embed Title'}
                            </label>
                            <input
                              type="text"
                              value={cmd.embedTitle || ''}
                              onChange={(e) => updateCustomCommand(cmd.id, { embedTitle: e.target.value })}
                              className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] text-slate-400">
                              {lang === 'ar' ? 'اللون' : 'Color'}
                            </label>
                            <input
                              type="color"
                              value={cmd.embedColor || '#7C3AED'}
                              onChange={(e) => updateCustomCommand(cmd.id, { embedColor: e.target.value })}
                              className="w-full h-9 bg-[#08070F] border border-purple-950/80 rounded-md p-1 cursor-pointer"
                            />
                          </div>
                        </div>
                      )}

                      {(['create_role', 'create_channel', 'create_role_and_channel'] as CustomCommandActionType[]).includes(
                        cmd.actionType
                      ) && (
                        <div className="bg-[#08070F] border border-purple-900/60 rounded-lg p-3.5 space-y-3">
                          <div className="text-[11px] font-semibold text-[#C4B5FD]">
                            {lang === 'ar'
                              ? 'إعدادات الإنشاء التلقائي (الاسم والرتبة والروم والصلاحيات)'
                              : 'Auto-Creation Settings (Name, Category & Permissions)'}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="block text-[11px] text-slate-400">
                                {lang === 'ar' ? 'إدخال الاسم' : 'Name Input Mode'}
                              </label>
                              <select
                                value={cmd.nameInputMode || 'optional'}
                                onChange={(e) =>
                                  updateCustomCommand(cmd.id, {
                                    nameInputMode: e.target.value as NameInputMode,
                                  })
                                }
                                className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-2.5 py-2 text-xs text-slate-100"
                              >
                                <option value="optional">{lang === 'ar' ? 'اختياري (مع اسم افتراضي)' : 'Optional (fallback default)'}</option>
                                <option value="required">{lang === 'ar' ? 'يطلب الاسم من العضو' : 'Required (prompt user)'}</option>
                                <option value="none">{lang === 'ar' ? 'ثابت بالاسم الافتراضي' : 'Fixed default name'}</option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="block text-[11px] text-slate-400">
                                {lang === 'ar' ? 'الاسم الافتراضي' : 'Default Name'}
                              </label>
                              <input
                                type="text"
                                maxLength={60}
                                value={cmd.defaultTargetName || ''}
                                onChange={(e) =>
                                  updateCustomCommand(cmd.id, { defaultTargetName: e.target.value })
                                }
                                placeholder={lang === 'ar' ? 'مثال: clan-room' : 'e.g. custom-room'}
                                className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="block text-[11px] text-slate-400">
                                {lang === 'ar' ? 'لون الرتبة الجديدة' : 'New Role Color'}
                              </label>
                              <input
                                type="color"
                                value={cmd.roleColor || '#7C3AED'}
                                onChange={(e) => updateCustomCommand(cmd.id, { roleColor: e.target.value })}
                                className="w-full h-9 bg-[#12101E] border border-purple-950/80 rounded-md p-1 cursor-pointer"
                              />
                            </div>
                          </div>

                          {cmd.nameInputMode === 'required' && (
                            <div className="space-y-1">
                              <label className="block text-[11px] text-slate-400">
                                {lang === 'ar' ? 'رسالة سؤال البوت عن الاسم' : 'Bot Prompt Message'}
                              </label>
                              <input
                                type="text"
                                maxLength={120}
                                value={cmd.namePromptText || ''}
                                onChange={(e) =>
                                  updateCustomCommand(cmd.id, { namePromptText: e.target.value })
                                }
                                placeholder={lang === 'ar' ? 'مثال: اكتب اسم الروم أو الرتبة المطلوب...' : 'Enter the requested name...'}
                                className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100"
                              />
                            </div>
                          )}

                          {(cmd.actionType === 'create_channel' || cmd.actionType === 'create_role_and_channel') && (
                            <div className="space-y-1">
                              <label className="block text-[11px] text-slate-400">
                                {lang === 'ar' ? 'التصنيف (Category) الذي يُنشأ فيه الروم' : 'Target Category'}
                              </label>
                              <select
                                value={cmd.targetCategoryId || ''}
                                onChange={(e) =>
                                  updateCustomCommand(cmd.id, { targetCategoryId: e.target.value })
                                }
                                className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-2.5 py-2 text-xs text-slate-100"
                              >
                                <option value="">{t(lang, 'selectCategoryPlaceholder')}</option>
                                {resources.categories.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-4 pt-1">
                            {(cmd.actionType === 'create_role' || cmd.actionType === 'create_role_and_channel') && (
                              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={cmd.assignCreatedRole !== false}
                                  onChange={(e) =>
                                    updateCustomCommand(cmd.id, { assignCreatedRole: e.target.checked })
                                  }
                                  className="w-3.5 h-3.5 accent-[#7C3AED] rounded"
                                />
                                <span>{lang === 'ar' ? 'إعطاء الرتبة الجديدة للعضو فوراً' : 'Auto-assign new role to user'}</span>
                              </label>
                            )}
                            {(cmd.actionType === 'create_channel' || cmd.actionType === 'create_role_and_channel') && (
                              <>
                                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(cmd.channelPrivate)}
                                    onChange={(e) =>
                                      updateCustomCommand(cmd.id, { channelPrivate: e.target.checked })
                                    }
                                    className="w-3.5 h-3.5 accent-[#7C3AED] rounded"
                                  />
                                  <span>{lang === 'ar' ? 'روم خاص (مخفي عن البقية)' : 'Private Channel'}</span>
                                </label>
                                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(cmd.channelReadOnly)}
                                    onChange={(e) =>
                                      updateCustomCommand(cmd.id, { channelReadOnly: e.target.checked })
                                    }
                                    className="w-3.5 h-3.5 accent-[#7C3AED] rounded"
                                  />
                                  <span>{lang === 'ar' ? 'للقراءة فقط (منع الكتابة)' : 'Read-Only Channel'}</span>
                                </label>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="block text-[11px] text-slate-400">
                          {cmd.actionType === 'ai_reply'
                            ? lang === 'ar'
                              ? 'توجيه شخصية الذكاء الاصطناعي لهذا الأمر'
                              : 'AI System Instruction for this Command'
                            : lang === 'ar'
                              ? 'نص الرد (يدعم {user} و {mention} و {created_role} و {created_channel} و {target_name})'
                              : 'Response Template ({user}, {mention}, {created_role}, {created_channel}, {target_name})'}
                        </label>
                        <textarea
                          rows={2}
                          value={cmd.responseTemplate}
                          onChange={(e) => updateCustomCommand(cmd.id, { responseTemplate: e.target.value })}
                          className="w-full bg-[#08070F] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                        />
                      </div>

                      {selectableRoles.length > 0 && (
                        <div className="space-y-1.5">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar'
                              ? 'الرتب المسموح لها بالأمر (اتركها فارغة حسب الصلاحية فقط)'
                              : 'Allowed Roles (optional)'}
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {selectableRoles.slice(0, 12).map((role) => {
                              const active = (cmd.allowedRoleIds || []).includes(role.id);
                              return (
                                <button
                                  key={role.id}
                                  type="button"
                                  onClick={() => toggleCustomAllowedRole(cmd.id, role.id)}
                                  className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                                    active
                                      ? 'bg-[#7C3AED]/25 border-[#7C3AED] text-white'
                                      : 'bg-[#08070F] border-purple-950/80 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  @{role.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(cmd.deleteInvocation)}
                          onChange={(e) =>
                            updateCustomCommand(cmd.id, { deleteInvocation: e.target.checked })
                          }
                          className="w-3.5 h-3.5 accent-[#7C3AED] rounded"
                        />
                        <span>{t(lang, 'deleteInvocationLabel')}</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Built-in System Commands (Enable + Full Customization) */}
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="border-b border-purple-950/60 pb-4 space-y-1">
          <h2 className="text-base font-semibold text-white">{t(lang, 'commandsTitle')}</h2>
          <p className="text-xs text-slate-400">{t(lang, 'commandsListDesc')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div className="max-w-xs space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'prefixLabel')}</label>
            <input
              type="text"
              maxLength={5}
              value={config.prefix}
              onChange={(e) => onChangeConfig({ prefix: e.target.value })}
              dir="ltr"
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {lang === 'ar'
              ? 'لتشغيل أوامر البادئة (!) داخل ديسكورد تأكد من تفعيل Message Content Intent في إعدادات البوت، أما أوامر السلاش (/) فتعمل مباشرة.'
              : 'Ensure Message Content Intent is enabled in Discord Developer Portal for (!) prefix commands; Slash (/) commands work automatically.'}
          </p>
        </div>

        <div className="divide-y divide-purple-950/50 border-t border-purple-950/60 pt-2">
          {AVAILABLE_SYSTEM_COMMANDS.map((cmd) => {
            const enabled = config.enabledCommands.includes(cmd.name);
            const ov = commandOverrides[cmd.name] || {};
            const isOpen = expandedSysCmd === cmd.name;
            const displayTrigger = ov.customName?.trim() ? ov.customName.trim() : cmd.name;

            return (
              <div key={cmd.name} className="py-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4 px-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-white" dir="ltr">
                        {prefix}
                        {displayTrigger}
                      </span>
                      <span className="text-[11px] font-mono text-[#A78BFA]" dir="ltr">
                        /{displayTrigger.toLowerCase()}
                      </span>
                      {ov.customName?.trim() && (
                        <span className="text-[11px] text-slate-500 font-mono">({cmd.name})</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      {lang === 'ar' ? cmd.descAr : cmd.descEn}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedSysCmd(isOpen ? null : cmd.name)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#08070F] border border-purple-950/80 hover:border-[#7C3AED] text-slate-300 rounded-md"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#A78BFA]" />
                      <span>{t(lang, 'customizeBtn')}</span>
                    </button>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleSystemCommand(cmd.name)}
                      className="w-4 h-4 accent-[#7C3AED] rounded shrink-0"
                    />
                  </div>
                </div>

                {isOpen && (
                  <div className="bg-[#08070F] border border-purple-950/80 rounded-xl p-3.5 sm:p-4 space-y-3 mx-0 sm:mx-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-[11px] text-slate-400">
                          {t(lang, 'customTriggerLabel')}
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={ov.customName || ''}
                          onChange={(e) =>
                            updateSystemOverride(cmd.name, {
                              customName: e.target.value.replace(/\s+/g, '_').replace(/^[!/]+/, ''),
                            })
                          }
                          placeholder={cmd.name}
                          dir="ltr"
                          className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                        />
                      </div>

                      {cmd.name === 'mute' && (
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'مدة الإسكات الافتراضية (دقائق)' : 'Default Mute Minutes'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={40320}
                            value={ov.durationMinutes || 10}
                            onChange={(e) =>
                              updateSystemOverride(cmd.name, {
                                durationMinutes: Math.max(1, Number(e.target.value) || 10),
                              })
                            }
                            className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                          />
                        </div>
                      )}

                      {cmd.name === 'clear' && (
                        <div className="space-y-1">
                          <label className="block text-[11px] text-slate-400">
                            {lang === 'ar' ? 'عدد الرسائل الافتراضي للمسح' : 'Default Clear Amount'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={ov.defaultAmount || 10}
                            onChange={(e) =>
                              updateSystemOverride(cmd.name, {
                                defaultAmount: Math.min(100, Math.max(1, Number(e.target.value) || 10)),
                              })
                            }
                            className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        {t(lang, 'customResponseLabel')}
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={ov.customResponse || ''}
                        onChange={(e) =>
                          updateSystemOverride(cmd.name, { customResponse: e.target.value })
                        }
                        placeholder={
                          lang === 'ar'
                            ? 'اتركه فارغاً للرد التلقائي أو اكتب رداً مخصصاً...'
                            : 'Leave blank for default reply or customize...'
                        }
                        className="w-full bg-[#12101E] border border-purple-950/80 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>

                    {selectableRoles.length > 0 && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] text-slate-400">
                          {lang === 'ar' ? 'رتب مسموح لها بتنفيذ الأمر' : 'Allowed Roles'}
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {selectableRoles.slice(0, 12).map((role) => {
                            const active = (ov.allowedRoleIds || []).includes(role.id);
                            return (
                              <button
                                key={role.id}
                                type="button"
                                onClick={() => toggleSysAllowedRole(cmd.name, role.id)}
                                className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                                  active
                                    ? 'bg-[#7C3AED]/25 border-[#7C3AED] text-white'
                                    : 'bg-[#12101E] border-purple-950/80 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                @{role.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(ov.deleteInvocation)}
                        onChange={(e) =>
                          updateSystemOverride(cmd.name, { deleteInvocation: e.target.checked })
                        }
                        className="w-3.5 h-3.5 accent-[#7C3AED] rounded"
                      />
                      <span>{t(lang, 'deleteInvocationLabel')}</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
