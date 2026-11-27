import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, Menu, Save } from 'lucide-react';
import type { AuditLogEntry, Language, PermissionKey } from '../types';
import { navLabels, t } from '../i18n/translations';

interface TopBarProps {
  lang: Language;
  activeTab: PermissionKey;
  guildName?: string;
  onOpenMenu: () => void;
  onSaveConfig: () => Promise<void>;
  saving: boolean;
  dirty: boolean;
  liveAlerts: AuditLogEntry[];
  onClearAlerts: () => void;
}

export function TopBar({
  lang,
  activeTab,
  guildName,
  onOpenMenu,
  onSaveConfig,
  saving,
  dirty,
  liveAlerts,
  onClearAlerts,
}: TopBarProps) {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const isGlobalTab = activeTab === 'custom_bot' || activeTab === 'owner_panel';

  return (
    <header className="sticky top-0 z-30 bg-[#0E0C1A]/90 backdrop-blur-md border-b border-purple-950/70 px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2.5 sm:gap-4">
      {/* Zone 1: Top-Right Hamburger Button (in RTL) + Breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label={lang === 'ar' ? 'فتح القائمة' : 'Open menu'}
          className="p-2 text-slate-200 bg-[#161229] border border-purple-900/70 hover:border-[#7C3AED] rounded-lg transition-colors shrink-0 touch-manipulation"
        >
          <Menu className="w-4 h-4" />
        </button>

        <img
          src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
          alt={t(lang, 'brandName')}
          referrerPolicy="no-referrer"
          className="w-7 h-7 rounded-full object-cover border border-purple-800/70 shrink-0 hidden sm:block"
        />

        <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm min-w-0">
          {guildName ? (
            <>
              <span className="text-slate-400 truncate max-w-[100px] sm:max-w-[180px] hidden sm:inline">{guildName}</span>
              <span className="text-purple-700 hidden sm:inline" aria-hidden="true">/</span>
            </>
          ) : null}
          <h1 className="font-semibold text-white whitespace-nowrap truncate">{navLabels[activeTab][lang]}</h1>
        </div>
      </div>

      {/* Zone 2 & 3: Alerts + Primary Save Action */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium bg-[#12101E] border border-purple-950/80 hover:border-[#7C3AED]/60 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Bell className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span className="hidden sm:inline">{t(lang, 'alertsButton')}</span>
            <span className="font-mono tabular-nums text-[#C4B5FD]">{liveAlerts.length}</span>
          </button>

          <AnimatePresence>
            {alertsOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="absolute end-0 mt-2 w-[calc(100vw-2rem)] max-w-xs sm:w-80 bg-[#12101E] border border-purple-900/70 rounded-xl shadow-2xl z-40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-purple-950/60 pb-2">
                  <span className="text-xs font-semibold text-slate-200">
                    {lang === 'ar' ? 'تنبيهات السيرفر الفورية' : 'Real-Time Alerts'}
                  </span>
                  {liveAlerts.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearAlerts}
                      className="text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      {t(lang, 'clearAlerts')}
                    </button>
                  )}
                </div>
                {liveAlerts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">{t(lang, 'noAlertsYet')}</p>
                ) : (
                  <div className="max-h-64 overflow-y-auto divide-y divide-purple-950/50">
                    {liveAlerts.slice(0, 8).map((a) => (
                      <div key={a.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span
                            className={
                              a.severity === 'critical'
                                ? 'text-red-400 font-medium'
                                : a.severity === 'warning'
                                  ? 'text-amber-400 font-medium'
                                  : 'text-[#A78BFA] font-medium'
                            }
                          >
                            {a.eventType}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {new Date(a.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{a.details}</p>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {!isGlobalTab && (
          <motion.button
            type="button"
            whileHover={{ scale: dirty ? 1.02 : 1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => void onSaveConfig()}
            disabled={saving || !dirty}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              dirty
                ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-md shadow-[#7C3AED]/25'
                : 'bg-[#12101E] border border-purple-950/80 text-slate-500 cursor-default'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? t(lang, 'saving') : t(lang, 'saveChanges')}</span>
          </motion.button>
        )}
      </div>
    </header>
  );
}
