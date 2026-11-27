import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { GuildResources, Language, PermissionKey, RolePermissionRule } from '../types';
import { navLabels, t } from '../i18n/translations';

interface RolesViewProps {
  lang: Language;
  resources: GuildResources;
  roles: RolePermissionRule[];
  onSaveRole: (role: Omit<RolePermissionRule, 'guildId' | 'ownerUid' | 'updatedAt'>) => Promise<void>;
  onDeleteRole: (roleId: string) => Promise<void>;
}

const ALL_PERMS: PermissionKey[] = [
  'overview',
  'tickets',
  'welcome',
  'auto_role',
  'temp_voice',
  'colors',
  'protection',
  'broadcast',
  'auto_send',
  'commands',
  'logs',
  'roles',
];

export function RolesView({ lang, resources, roles, onSaveRole, onDeleteRole }: RolesViewProps) {
  const [selectedDiscordRoleId, setSelectedDiscordRoleId] = useState('');
  const [saving, setSaving] = useState(false);

  const availableDiscordRoles = useMemo(() => {
    const existingIds = new Set(roles.map((r) => r.discordRoleId).filter(Boolean));
    return resources.roles.filter((r) => !r.managed && !existingIds.has(r.id));
  }, [resources.roles, roles]);

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = resources.roles.find((r) => r.id === selectedDiscordRoleId);
    if (!target) return;
    setSaving(true);
    try {
      await onSaveRole({
        id: `role_${target.id}`,
        roleName: target.name,
        discordRoleId: target.id,
        colorHex: target.color || '#7C3AED',
        permissions: ['overview', 'tickets', 'logs'],
      });
      setSelectedDiscordRoleId('');
    } finally {
      setSaving(false);
    }
  };

  const togglePerm = async (rule: RolePermissionRule, key: PermissionKey) => {
    const exists = rule.permissions.includes(key);
    const next = exists ? rule.permissions.filter((p) => p !== key) : [...rule.permissions, key];
    await onSaveRole({
      id: rule.id,
      roleName: rule.roleName,
      discordRoleId: rule.discordRoleId,
      colorHex: rule.colorHex,
      permissions: next,
    });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="border-b border-purple-950/60 pb-4 space-y-1">
          <h2 className="text-base font-semibold text-white">{t(lang, 'rolesTitle')}</h2>
          <p className="text-xs text-slate-400">{t(lang, 'rolesDesc')}</p>
        </div>

        <form onSubmit={(e) => void handleAddRole(e)} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-0 sm:min-w-[220px] w-full sm:w-auto space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'selectRoleToAdd')}</label>
            <select
              value={selectedDiscordRoleId}
              onChange={(e) => setSelectedDiscordRoleId(e.target.value)}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            >
              <option value="">{t(lang, 'selectRolePlaceholder')}</option>
              {availableDiscordRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  @ {r.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={saving || !selectedDiscordRoleId}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(lang, 'addRoleBtn')}</span>
          </button>
        </form>
      </section>

      {roles.length === 0 ? (
        <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-6 text-xs text-slate-400">
          {lang === 'ar'
            ? 'حالياً أصحاب صلاحية Administrator يملكون التحكم الكامل. أضف رتباً من السيرفر أعلاه لمنحهم صلاحيات مخصصة.'
            : 'Administrators have full access by default. Add Discord roles above to grant custom dashboard permissions.'}
        </div>
      ) : (
        <div className="space-y-4">
          {roles.map((rule) => (
            <section
              key={rule.id}
              className="bg-[#12101E] border border-purple-950/70 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-4 border-b border-purple-950/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: rule.colorHex || '#7C3AED' }}
                  />
                  <span className="text-sm font-semibold text-white">@ {rule.roleName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteRole(rule.id)}
                  className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {ALL_PERMS.map((perm) => {
                  const active = rule.permissions.includes(perm);
                  return (
                    <label
                      key={perm}
                      className="flex items-center gap-2 px-3 py-2 bg-[#08070F] border border-purple-950/80 rounded-lg cursor-pointer hover:border-[#7C3AED]/60"
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => void togglePerm(rule, perm)}
                        className="w-3.5 h-3.5 accent-[#7C3AED] rounded"
                      />
                      <span className="text-xs text-slate-200">{navLabels[perm][lang]}</span>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
