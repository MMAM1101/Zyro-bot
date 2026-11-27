import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bot,
  Coins,
  FileText,
  Globe,
  LayoutGrid,
  LogOut,
  Megaphone,
  MessageSquareHeart,
  MessageSquareQuote,
  Mic,
  Palette,
  ScrollText,
  SendHorizontal,
  Server,
  Shield,
  ShieldCheck,
  Terminal,
  Ticket,
  TrendingUp,
  UserCheck,
  UsersRound,
  X,
} from 'lucide-react';
import type { DiscordGuildSummary, DiscordUserSession, Language, PermissionKey } from '../types';
import { navLabels, t } from '../i18n/translations';

interface SidebarProps {
  lang: Language;
  activeTab: PermissionKey;
  onSelectTab: (tab: PermissionKey) => void;
  allowedTabs: PermissionKey[];
  user: DiscordUserSession;
  activeGuild: DiscordGuildSummary | null;
  open: boolean;
  onClose: () => void;
  onSwitchGuildView: () => void;
  onToggleLang: () => void;
  onLogout: () => void;
}

const ICONS: Record<PermissionKey, React.ComponentType<{ className?: string }>> = {
  overview: LayoutGrid,
  tickets: Ticket,
  welcome: MessageSquareHeart,
  auto_role: UserCheck,
  temp_voice: Mic,
  colors: Palette,
  levels: TrendingUp,
  credits: Coins,
  say: MessageSquareQuote,
  rules: ScrollText,
  protection: Shield,
  broadcast: Megaphone,
  auto_send: SendHorizontal,
  commands: Terminal,
  logs: FileText,
  roles: UsersRound,
  custom_bot: Bot,
  owner_panel: ShieldCheck,
};

const NAV_ORDER: PermissionKey[] = [
  'overview',
  'owner_panel',
  'custom_bot',
  'tickets',
  'welcome',
  'auto_role',
  'temp_voice',
  'colors',
  'levels',
  'credits',
  'say',
  'rules',
  'protection',
  'broadcast',
  'auto_send',
  'commands',
  'logs',
  'roles',
];

export function Sidebar({
  lang,
  activeTab,
  onSelectTab,
  allowedTabs,
  user,
  activeGuild,
  open,
  onClose,
  onSwitchGuildView,
  onToggleLang,
  onLogout,
}: SidebarProps) {
  const [emblemErr, setEmblemErr] = useState(false);

  const visibleTabs = NAV_ORDER.filter((key) => {
    if (!allowedTabs.includes(key)) return false;
    if (!activeGuild && key !== 'custom_bot' && key !== 'owner_panel') return false;
    return true;
  });

  const handleSelect = (key: PermissionKey) => {
    onSelectTab(key);
    onClose();
  };

  const renderBrandLogo = (sizeClass = 'w-8 h-8') =>
    !emblemErr ? (
      <img
        src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
        alt={t(lang, 'brandName')}
        referrerPolicy="no-referrer"
        onError={() => setEmblemErr(true)}
        className={`${sizeClass} rounded-full object-cover border border-purple-800/70 shrink-0`}
      />
    ) : (
      <div
        className={`${sizeClass} rounded-full bg-[#7C3AED] flex items-center justify-center text-white font-bold text-sm shrink-0`}
      >
        Z
      </div>
    );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ x: lang === 'ar' ? 300 : -300 }}
            animate={{ x: 0 }}
            exit={{ x: lang === 'ar' ? 300 : -300 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative w-72 max-w-[85vw] h-dvh overscroll-contain bg-[#0E0C1A] border-e border-purple-950/80 flex flex-col justify-between z-10 shadow-2xl"
          >
            <div className="overflow-y-auto flex-1">
              <div className="px-4 py-3.5 border-b border-purple-950/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderBrandLogo('w-8 h-8')}
                  <span className="font-bold text-base text-white truncate">{t(lang, 'brandName')}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onToggleLang}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-300 bg-[#161229] border border-purple-900/70 hover:border-[#7C3AED] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
                    className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-purple-950/60"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 border-b border-purple-950/70">
                {activeGuild ? (
                  <div className="bg-[#12101E] border border-purple-950/80 rounded-xl p-3 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {activeGuild.iconUrl ? (
                        <img
                          src={activeGuild.iconUrl}
                          alt={activeGuild.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-purple-950/60 flex items-center justify-center text-xs font-bold text-purple-200 shrink-0">
                          {activeGuild.name.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">{activeGuild.name}</div>
                        <div className="text-[11px] text-purple-400">
                          {user.isSiteOwner ? (lang === 'ar' ? 'مالك الموقع' : 'Site Owner') : 'Administrator'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSwitchGuildView();
                      }}
                      title={t(lang, 'switchServer')}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-purple-900/40 rounded-md transition-colors shrink-0"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSwitchGuildView();
                    }}
                    className="w-full bg-[#12101E] hover:bg-[#191529] border border-purple-950/80 hover:border-[#7C3AED] rounded-xl p-3 flex items-center justify-between gap-2.5 transition-colors text-start"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-purple-950/60 flex items-center justify-center text-[#A78BFA] shrink-0">
                        <Server className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {lang === 'ar' ? 'اختيار سيرفر' : 'Select a Server'}
                        </div>
                        <div className="text-[11px] text-purple-400">
                          {user.isSiteOwner ? (lang === 'ar' ? 'مالك الموقع' : 'Site Owner') : t(lang, 'switchServer')}
                        </div>
                      </div>
                    </div>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                )}
              </div>

              <nav className="p-3 flex flex-col gap-1">
                {visibleTabs.map((key) => {
                  const Icon = ICONS[key];
                  const isActive = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelect(key)}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#7C3AED]/20 border border-[#7C3AED]/50 text-white'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-purple-950/40'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#A78BFA]' : ''}`} />
                      <span>{navLabels[key][lang]}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-t border-purple-950/70 bg-[#0A0814]">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.globalName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-purple-950 flex items-center justify-center text-[11px] font-bold text-purple-200 shrink-0">
                    {user.username.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-200 truncate">{user.globalName}</div>
                  <div className="text-[11px] text-slate-500 truncate">@{user.username}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="p-1.5 text-slate-400 hover:text-red-400 rounded-md hover:bg-purple-950/60 transition-colors shrink-0"
                title={t(lang, 'logout')}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
