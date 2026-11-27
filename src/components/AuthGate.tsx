import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, ExternalLink, Globe, Loader2, Shield, Sparkles, Ticket, Users, X } from 'lucide-react';
import type { DiscordUserSession, Language } from '../types';
import { t } from '../i18n/translations';

interface AuthGateProps {
  lang: Language;
  onToggleLang: () => void;
  oauthConfigured: boolean;
  onAuthSuccess: (token: string, user: DiscordUserSession) => void;
  onAuthError?: (msg: string) => void;
}

interface PendingOAuthBundle {
  url: string;
  nonce: string;
  pollSecret: string;
  fetchedAt: number;
}

export function AuthGate({ lang, onToggleLang, oauthConfigured, onAuthSuccess }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [waitingApproval, setWaitingApproval] = useState(false);
  const [bundle, setBundle] = useState<PendingOAuthBundle | null>(null);
  const [activePollTarget, setActivePollTarget] = useState<PendingOAuthBundle | null>(null);
  const [blockedFallbackUrl, setBlockedFallbackUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgErr, setImgErr] = useState(false);
  const completedRef = useRef(false);

  const fetchOAuthBundle = useCallback(async (): Promise<PendingOAuthBundle | null> => {
    try {
      const res = await fetch(`/api/auth/discord/url?origin=${encodeURIComponent(window.location.origin)}`);
      const data = (await res.json()) as {
        configured: boolean;
        url?: string;
        nonce?: string;
        pollSecret?: string;
      };
      if (data.configured && data.url && data.nonce && data.pollSecret) {
        const next: PendingOAuthBundle = {
          url: data.url,
          nonce: data.nonce,
          pollSecret: data.pollSecret,
          fetchedAt: Date.now(),
        };
        setBundle(next);
        return next;
      }
    } catch {
      // handled by caller
    }
    return null;
  }, []);

  useEffect(() => {
    void fetchOAuthBundle();
    const refreshId = window.setInterval(() => {
      if (!waitingApproval) {
        void fetchOAuthBundle();
      }
    }, 4 * 60 * 1000);
    return () => window.clearInterval(refreshId);
  }, [fetchOAuthBundle, oauthConfigured, waitingApproval]);

  const checkPollOnce = useCallback(
    async (target: PendingOAuthBundle) => {
      if (completedRef.current) return;
      try {
        const res = await fetch('/api/auth/discord/poll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ nonce: target.nonce, pollSecret: target.pollSecret }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          status: 'pending' | 'authenticated' | 'expired' | 'forbidden' | 'invalid';
          token?: string;
          user?: DiscordUserSession;
        };
        if (data.status === 'authenticated' && data.token && data.user) {
          completedRef.current = true;
          setWaitingApproval(false);
          setActivePollTarget(null);
          onAuthSuccess(data.token, data.user);
        } else if (data.status === 'expired') {
          setWaitingApproval(false);
          setActivePollTarget(null);
          void fetchOAuthBundle();
        }
      } catch {
        // ignore transient network errors while polling
      }
    },
    [fetchOAuthBundle, onAuthSuccess]
  );

  useEffect(() => {
    if (!waitingApproval || !activePollTarget) return;

    const intervalId = window.setInterval(() => {
      void checkPollOnce(activePollTarget);
    }, 1100);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkPollOnce(activePollTarget);
      }
    };

    const onWakeup = () => {
      void checkPollOnce(activePollTarget);
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('zyro-oauth-wakeup', onWakeup);

    const expireTimer = window.setTimeout(() => {
      setWaitingApproval(false);
      setActivePollTarget(null);
      void fetchOAuthBundle();
    }, 5 * 60 * 1000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(expireTimer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('zyro-oauth-wakeup', onWakeup);
    };
  }, [activePollTarget, checkPollOnce, fetchOAuthBundle, waitingApproval]);

  const handleDiscordLogin = async () => {
    setErrorMsg(null);
    setBlockedFallbackUrl(null);
    completedRef.current = false;

    // Use prefetched bundle if fresh (< 4 minutes) so window.open runs synchronously in the user click gesture (iOS Safari safe)
    let activeBundle = bundle && Date.now() - bundle.fetchedAt < 4 * 60 * 1000 ? bundle : null;

    if (!activeBundle) {
      setLoading(true);
      activeBundle = await fetchOAuthBundle();
      setLoading(false);
    }

    if (!activeBundle) {
      setErrorMsg(
        lang === 'ar'
          ? 'تسجيل الدخول عبر الديسكورد يحتاج إعداد مفاتيح التطبيق على الخادم.'
          : 'Discord OAuth requires application credentials configured on the server.'
      );
      return;
    }

    // Consume current bundle for this attempt and prefetch a fresh one in case user cancels/retries
    setActivePollTarget(activeBundle);
    setWaitingApproval(true);
    setBundle(null);

    const popup = window.open(activeBundle.url, 'zyro_discord_oauth', 'width=560,height=740');
    if (!popup) {
      setBlockedFallbackUrl(activeBundle.url);
      setErrorMsg(
        lang === 'ar'
          ? 'المتصفح منع النافذة المنبثقة. اضغط على الزر أدناه لفتح تأكيد ديسكورد مع البقاء هنا.'
          : 'Popup was blocked by the browser. Tap the button below to authorize Discord while staying here.'
      );
    }
  };

  const handleCancelWaiting = () => {
    setWaitingApproval(false);
    setActivePollTarget(null);
    setBlockedFallbackUrl(null);
    setErrorMsg(null);
    void fetchOAuthBundle();
  };

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-dvh bg-[#08070F] text-slate-100 flex flex-col justify-between overflow-x-clip relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[min(780px,100vw)] h-[360px] rounded-full bg-[#7C3AED]/15 blur-3xl"
      />

      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 border-b border-purple-950/60 relative z-10">
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {!imgErr ? (
            <img
              src="/assets/aistudio/logo-02-slant-bars_8ee9242b.png"
              alt={t(lang, 'brandName')}
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="w-9 h-9 rounded-full object-cover border border-purple-800/70"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-[#7C3AED] flex items-center justify-center text-white font-bold text-sm">
              Z
            </div>
          )}
          <span className="text-lg font-bold tracking-tight">{t(lang, 'brandName')}</span>
        </div>

        <button
          type="button"
          onClick={onToggleLang}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#12101E]/90 border border-purple-950/80 hover:border-[#7C3AED]/60 rounded-lg transition-colors whitespace-nowrap shrink-0 touch-manipulation"
        >
          <Globe className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span>{t(lang, 'switchLang')}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10 sm:py-14 relative z-10">
        <div className="w-full max-w-4xl space-y-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="text-center max-w-2xl mx-auto space-y-5"
          >
            <h1
              className="text-3xl sm:text-5xl font-bold text-white leading-tight tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {t(lang, 'loginTitle')}
            </h1>
            <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
              {t(lang, 'loginSubtitle')}
            </p>

            {errorMsg && (
              <div className="max-w-md mx-auto p-3.5 rounded-lg bg-amber-950/40 border border-amber-800/60 text-xs text-amber-200 space-y-2.5">
                <p>{errorMsg}</p>
                {blockedFallbackUrl && (
                  <a
                    href={blockedFallbackUrl}
                    target="zyro_discord_oauth"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold transition-colors"
                  >
                    <span>{lang === 'ar' ? 'فتح تأكيد ديسكورد الآن' : 'Open Discord Authorization'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {waitingApproval && activePollTarget && !errorMsg && (
              <div className="max-w-md mx-auto p-3.5 rounded-xl bg-[#12101E]/95 border border-[#7C3AED]/40 text-xs text-slate-200 space-y-2.5">
                <div className="flex items-center justify-center gap-2 text-[#C4B5FD] font-medium">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'في انتظار تأكيد الربط من ديسكورد — ارجع هنا فور الموافقة'
                      : 'Waiting for Discord authorization — return here once approved'}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <a
                    href={activePollTarget.url}
                    target="zyro_discord_oauth"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED]/20 hover:bg-[#7C3AED]/30 text-[#C4B5FD] border border-[#7C3AED]/40 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إعادة فتح نافذة ديسكورد' : 'Reopen Discord'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCancelWaiting}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-300 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 flex justify-center">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => void handleDiscordLogin()}
                disabled={loading || !oauthConfigured}
                className="inline-flex items-center gap-3 px-7 py-3.5 text-sm font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-xl shadow-lg shadow-[#7C3AED]/25 transition-colors whitespace-nowrap touch-manipulation"
              >
                <span>{t(lang, 'loginWithDiscord')}</span>
                <ArrowIcon className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div className="bg-[#12101E]/85 border border-purple-950/70 rounded-xl p-5 space-y-2.5">
              <Ticket className="w-5 h-5 text-[#A78BFA]" />
              <h2 className="text-sm font-semibold text-slate-100">
                {lang === 'ar' ? 'بانل التذاكر المتكامل' : 'Ticket Panel Studio'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {lang === 'ar'
                  ? 'ارفع البنر، اختر بين الإمبيد أو رسالة عادية أو صورة فقط، وانشر البانل مباشرة في الروم.'
                  : 'Upload banners, choose embed or plain message modes, and publish panels directly to Discord.'}
              </p>
            </div>

            <div className="bg-[#12101E]/85 border border-purple-950/70 rounded-xl p-5 space-y-2.5">
              <Sparkles className="w-5 h-5 text-fuchsia-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                {lang === 'ar' ? 'أوامر مخصصة بالذكاء الاصطناعي' : 'AI Command Builder'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {lang === 'ar'
                  ? 'اكتب فكرة الأمر فقط وسيتولى الذكاء الاصطناعي بناءه وتشغيله بالبادئة والسلاش.'
                  : 'Describe any command behavior and AI creates a live Prefix and Slash command automatically.'}
              </p>
            </div>

            <div className="bg-[#12101E]/85 border border-purple-950/70 rounded-xl p-5 space-y-2.5">
              <Shield className="w-5 h-5 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                {lang === 'ar' ? 'حماية وبرودكاست تلقائي' : 'Protection & Relay'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {lang === 'ar'
                  ? 'حماية فورية ضد الروابط والسبام مع روم برودكاست يرسل الملصقات والصور للجميع تلقائياً.'
                  : 'Auto-protection filters and a broadcast relay channel forwarding messages, images, and stickers.'}
              </p>
            </div>
          </motion.div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-4 border-t border-purple-950/60 flex items-center justify-between text-xs text-slate-500 relative z-10">
        <span className="inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[#A78BFA]" />
          {t(lang, 'brandName')}
        </span>
        <span>{lang === 'ar' ? 'لإدارة سيرفرات ديسكورد' : 'Discord Server Customization'}</span>
      </footer>
    </div>
  );
}
