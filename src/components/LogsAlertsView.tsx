import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { AuditLogEntry, GuildConfig, GuildResources, Language, LogSeverity } from '../types';
import { t } from '../i18n/translations';

interface LogsAlertsViewProps {
  lang: Language;
  config: GuildConfig;
  resources: GuildResources;
  onChangeConfig: (patch: Partial<GuildConfig>) => void;
  logs: AuditLogEntry[];
}

export function LogsAlertsView({
  lang,
  config,
  resources,
  onChangeConfig,
  logs,
}: LogsAlertsViewProps) {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | LogSeverity>('all');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (severityFilter !== 'all' && entry.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        entry.eventType.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q)
      );
    });
  }, [logs, search, severityFilter]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-white border-b border-purple-950/60 pb-4">
          {t(lang, 'logsTitle')}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-400">{t(lang, 'logChannelLabel')}</label>
            <select
              value={config.logChannelId}
              onChange={(e) => onChangeConfig({ logChannelId: e.target.value })}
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
            <label className="block text-xs text-slate-400">{t(lang, 'webhookUrlLabel')}</label>
            <input
              type="url"
              value={config.webhookAlertUrl}
              onChange={(e) => onChangeConfig({ webhookAlertUrl: e.target.value })}
              placeholder="https://discord.com/api/webhooks/..."
              dir="ltr"
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
        </div>
      </section>

      <section className="bg-[#12101E] border border-purple-950/70 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0 sm:min-w-[200px] w-full sm:w-auto">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchLogsPlaceholder')}
              className="w-full bg-[#08070F] border border-purple-950/80 rounded-lg ps-9 pe-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | LogSeverity)}
            className="bg-[#08070F] border border-purple-950/80 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#7C3AED]"
          >
            <option value="all">{lang === 'ar' ? 'كل الأحداث' : 'All Severities'}</option>
            <option value="info">{lang === 'ar' ? 'معلومات' : 'Info'}</option>
            <option value="warning">{lang === 'ar' ? 'تحذير' : 'Warning'}</option>
            <option value="critical">{lang === 'ar' ? 'حرج' : 'Critical'}</option>
          </select>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            {lang === 'ar' ? 'لا توجد سجلات مطابقة حالياً.' : 'No matching audit logs yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="border-b border-purple-950/60 text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-medium text-start">{lang === 'ar' ? 'الحدث' : 'Event'}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{lang === 'ar' ? 'المنفذ' : 'Actor'}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{lang === 'ar' ? 'التفاصيل' : 'Details'}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{lang === 'ar' ? 'الوقت' : 'Time'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-950/50">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-purple-950/20">
                    <td className="py-3 px-3 font-mono whitespace-nowrap">
                      <span
                        className={
                          log.severity === 'critical'
                            ? 'text-red-400'
                            : log.severity === 'warning'
                              ? 'text-amber-400'
                              : 'text-[#A78BFA]'
                        }
                      >
                        {log.eventType}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{log.actor}</td>
                    <td className="py-3 px-3 text-slate-300">{log.details}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
