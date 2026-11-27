import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Bot, ExternalLink, LogOut, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import type { DiscordGuildSummary, DiscordUserSession, Language } from '../types';
import { t } from '../i18n/translations';

interface GuildSelectorViewProps {
  lang: Language;
  user: DiscordUserSession;
  guilds: DiscordGuildSummary[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSelectGuild: (guildId: string) => void;
  onOpenCustomBots: () => void;
  onOpenOwnerPanel?: () => void;
  onLogout: () => Promise<void>;
  onToggleLang: () => void;
}

export function GuildSelectorView({
  lang,
  user,
  guilds,
  loading,
  onRefresh,
  onSelectGuild,
  onOpenCustomBots,
  onOpenOwnerPanel,
  onLogout,
  onToggleLang,
}: GuildSelectorViewProps) {
  const [refreshing, setRefreshing] = useState(false);
  const joinedGuilds = guilds.filter((g) => g.botInGuild);
  const invitableGuilds = guilds.filter((g) => !g.botInGuild);
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#08070F] text-slate-100 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 border-b border-purple-950/60 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <img
            src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
            alt={t(lang, 'brandName')}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover border border-purple-800/70 shrink-0"
          />
          <span className="font-bold text-base truncate">{t(lang, 'brandName')}</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3 py-1.5 text-xs text-slate-300 bg-[#12101E] border border-purple-950/80 hover:border-[#7C3AED] rounded-lg transition-colors"
          >
            {t(lang, 'switchLang')}
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-400 hover:text-red-400 bg-[#12101E] border border-purple-950/80 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t(lang, 'logout')}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A78BFA]">
              <span>
                {user.globalName} · @{user.username}
              </span>
              {user.isSiteOwner && (
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-500/15 border border-amber-500/40 text-amber-300 rounded-md">
                  {lang === 'ar' ? 'مالك الموقع' : 'Site Owner'}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white">{t(lang, 'selectServerTitle')}</h1>
            <p className="text-xs text-slate-400">{t(lang, 'selectServerSubtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user.isSiteOwner && onOpenOwnerPanel && (
              <button
                type="button"
                onClick={onOpenOwnerPanel}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 rounded-lg transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                <span>{t(lang, 'ownerPanelNavBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCustomBots}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg transition-colors shadow-md shadow-[#7C3AED]/20"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{t(lang, 'customBotNavBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#12101E] border border-purple-950/80 hover:border-[#7C3AED] text-slate-200 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#A78BFA] ${refreshing ? 'animate-spin' : ''}`} />
              <span>{t(lang, 'refreshServersBtn')}</span>
            </button>
          </div>
        </div>

        {guilds.length === 0 && !loading ? (
          <div className="bg-[#12101E] border border-purple-950/70 rounded-xl p-10 text-center text-sm text-slate-400">
            {t(lang, 'noAdminServers')}
          </div>
        ) : (
          <>
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-200">{t(lang, 'activeServersTitle')}</h2>
              {joinedGuilds.length === 0 ? (
                <div className="bg-[#12101E]/70 border border-purple-950/70 rounded-xl p-6 text-xs text-slate-400">
                  {t(lang, 'noJoinedServers')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {joinedGuilds.map((g, idx) => (
                    <motion.button
                      key={g.id}
                      type="button"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: idx * 0.04 }}
                      whileHover={{ y: -2 }}
                      onClick={() => onSelectGuild(g.id)}
                      className="text-start bg-[#12101E] hover:bg-[#191529] border border-purple-950/80 hover:border-[#7C3AED] rounded-xl p-5 transition-colors flex items-center justify-between gap-4 group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {g.iconUrl ? (
                          <img
                            src={g.iconUrl}
                            alt={g.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-xl object-cover border border-purple-900/70 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-purple-950/60 border border-purple-800/60 flex items-center justify-center text-purple-200 font-bold shrink-0">
                            {g.name.slice(0, 2)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-100 truncate">{g.name}</div>
                          <div className="text-[11px] text-emerald-400 mt-0.5 font-mono tabular-nums">
                            {g.memberCount ? `${g.memberCount} ${t(lang, 'serverMembers')}` : 'Administrator'}
                          </div>
                        </div>
                      </div>
                      <ArrowIcon className="w-4 h-4 text-slate-500 group-hover:text-[#A78BFA] transition-colors shrink-0" />
                    </motion.button>
                  ))}
                </div>
              )}
            </section>

            {invitableGuilds.length > 0 && (
              <section className="space-y-4 pt-4 border-t border-purple-950/60">
                <h2 className="text-sm font-semibold text-slate-300">{t(lang, 'inviteServersTitle')}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {invitableGuilds.map((g) => (
                    <div
                      key={g.id}
                      className="bg-[#0E0C1A] border border-purple-950/70 rounded-xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {g.iconUrl ? (
                          <img
                            src={g.iconUrl}
                            alt={g.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover opacity-75 border border-purple-900/60 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#12101E] border border-purple-950/80 flex items-center justify-center text-slate-500 shrink-0">
                            <Server className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-200 truncate">{g.name}</div>
                          <div className="text-[11px] text-slate-500">Administrator</div>
                        </div>
                      </div>
                      {g.inviteUrl && (
                        <a
                          href={g.inviteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>{t(lang, 'inviteBotBtn')}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
