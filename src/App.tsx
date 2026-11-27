import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type {
  AiCommandBatchResult,
  AuditLogEntry,
  AutoRoleSettings,
  BroadcastCampaign,
  ColorRoleOption,
  ColorsSettings,
  CreditsSettings,
  DiscordGuildSummary,
  DiscordUserSession,
  GuildConfig,
  GuildResources,
  Language,
  LevelsSettings,
  MembershipSettings,
  PermissionKey,
  RolePermissionRule,
  RulesPanelSettings,
  SaySettings,
  TempVoiceSettings,
  ToastNotice,
  WelcomeCardLayout,
} from './types';
import { t } from './i18n/translations';
import { auth, signOutFirebase, testConnection } from './lib/firebase';
import { createDefaultGuildConfig } from './lib/defaults';
import {
  addBroadcastToFirestore,
  deleteRolePermissionFromFirestore,
  ensureUserProfile,
  loadOrCreateGuildInFirestore,
  saveGuildConfigToFirestore,
  saveRolePermissionToFirestore,
  subscribeGuildSubcollections,
} from './lib/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { GuildSelectorView } from './components/GuildSelectorView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { TicketsView } from './components/TicketsView';
import { WelcomeView } from './components/WelcomeView';
import { AutoRoleView } from './components/AutoRoleView';
import { TempVoiceView } from './components/TempVoiceView';
import { ColorsView } from './components/ColorsView';
import { ProtectionView } from './components/ProtectionView';
import { BroadcastView } from './components/BroadcastView';
import { AutoSendView } from './components/AutoSendView';
import { CommandsView } from './components/CommandsView';
import { LogsAlertsView } from './components/LogsAlertsView';
import { RolesView } from './components/RolesView';
import { CustomBotView } from './components/CustomBotView';
import { OwnerPanelView } from './components/OwnerPanelView';
import { LevelsView } from './components/LevelsView';
import { CreditsView } from './components/CreditsView';
import { SayView } from './components/SayView';
import { RulesView } from './components/RulesView';

const ALL_TABS: PermissionKey[] = [
  'overview',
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
  'custom_bot',
];

const EMPTY_RESOURCES: GuildResources = {
  textChannels: [],
  categories: [],
  roles: [],
  memberCount: 0,
};

const STORAGE_GUILD_KEY = 'zyro_selected_guild';
const STORAGE_TAB_KEY = 'zyro_active_tab';
const STORAGE_CFG_PREFIX = 'zyro_guild_cfg_';
const STORAGE_SESSION_TOKEN_KEY = 'zyro_session_token';

function readSavedSessionToken(): string {
  try {
    return window.localStorage.getItem(STORAGE_SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function writeSavedSessionToken(token: string): void {
  try {
    if (token) {
      window.localStorage.setItem(STORAGE_SESSION_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(STORAGE_SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readSavedTab(): PermissionKey {
  try {
    const raw = window.localStorage.getItem(STORAGE_TAB_KEY) as PermissionKey | null;
    if (raw && (ALL_TABS.includes(raw) || raw === 'owner_panel')) return raw;
  } catch {
    // ignore storage errors
  }
  return 'overview';
}

function readSavedGuildId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_GUILD_KEY) || null;
  } catch {
    return null;
  }
}

const STORAGE_MEDIA_PREFIX = 'zyro_media_';

function cacheUploadedMedia(url: string, dataUrl: string): void {
  try {
    const cleanUrl = url.split('?')[0].trim();
    const match = cleanUrl.match(/\/uploads\/banners\/([a-zA-Z0-9_\-]+\.(?:png|jpg|jpeg|webp|gif))$/i);
    if (!match) return;
    window.localStorage.setItem(`${STORAGE_MEDIA_PREFIX}${match[1]}`, dataUrl);
  } catch {
    // ignore storage quota errors
  }
}

function collectMediaFilesFromConfig(cfg: GuildConfig): Array<{ filename: string; dataUrl: string }> {
  const filenames = new Set<string>();
  const scan = (val: unknown) => {
    if (typeof val === 'string') {
      const m = val.split('?')[0].trim().match(/\/uploads\/banners\/([a-zA-Z0-9_\-]+\.(?:png|jpg|jpeg|webp|gif))$/i);
      if (m) filenames.add(m[1]);
    } else if (Array.isArray(val)) {
      for (const item of val) scan(item);
    } else if (val && typeof val === 'object') {
      for (const v of Object.values(val as Record<string, unknown>)) scan(v);
    }
  };
  scan(cfg);
  const files: Array<{ filename: string; dataUrl: string }> = [];
  for (const fn of filenames) {
    try {
      const cached = window.localStorage.getItem(`${STORAGE_MEDIA_PREFIX}${fn}`);
      if (cached && cached.startsWith('data:image/')) {
        files.push({ filename: fn, dataUrl: cached });
      }
    } catch {
      // ignore storage errors
    }
  }
  return files;
}

function mergeGuildConfigsDeep(base: GuildConfig, incoming?: Partial<GuildConfig> | null): GuildConfig {
  if (!incoming) return base;
  return {
    ...base,
    ...incoming,
    welcomeCard:
      base.welcomeCard || incoming.welcomeCard
        ? { ...(base.welcomeCard || {}), ...(incoming.welcomeCard || {}) } as WelcomeCardLayout
        : undefined,
    autoRole:
      base.autoRole || incoming.autoRole
        ? { ...(base.autoRole || {}), ...(incoming.autoRole || {}) } as AutoRoleSettings
        : undefined,
    tempVoice:
      base.tempVoice || incoming.tempVoice
        ? { ...(base.tempVoice || {}), ...(incoming.tempVoice || {}) } as TempVoiceSettings
        : undefined,
    colors:
      base.colors || incoming.colors
        ? { ...(base.colors || {}), ...(incoming.colors || {}) } as ColorsSettings
        : undefined,
    membership:
      base.membership || incoming.membership
        ? ({ ...(base.membership || {}), ...(incoming.membership || {}) } as MembershipSettings)
        : undefined,
    levels:
      base.levels || incoming.levels
        ? ({ ...(base.levels || {}), ...(incoming.levels || {}) } as LevelsSettings)
        : undefined,
    credits:
      base.credits || incoming.credits
        ? ({ ...(base.credits || {}), ...(incoming.credits || {}) } as CreditsSettings)
        : undefined,
    say:
      base.say || incoming.say
        ? ({ ...(base.say || {}), ...(incoming.say || {}) } as SaySettings)
        : undefined,
    rulesPanel:
      base.rulesPanel || incoming.rulesPanel
        ? ({ ...(base.rulesPanel || {}), ...(incoming.rulesPanel || {}) } as RulesPanelSettings)
        : undefined,
    commandOverrides: {
      ...(base.commandOverrides || {}),
      ...(incoming.commandOverrides || {}),
    },
  };
}

function readCachedGuildConfig(guildId: string): GuildConfig | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_CFG_PREFIX}${guildId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuildConfig;
    return parsed && parsed.guildId === guildId ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedGuildConfig(guildId: string, cfg: GuildConfig): void {
  try {
    window.localStorage.setItem(`${STORAGE_CFG_PREFIX}${guildId}`, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

function consumeHashAuthToken(): string {
  try {
    const hash = window.location.hash || '';
    if (!hash.includes('zyro_token=')) return '';
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const token = params.get('zyro_token') || '';
    params.delete('zyro_token');
    const rest = params.toString();
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search + (rest ? `#${rest}` : '')
    );
    return token;
  } catch {
    return '';
  }
}

function DashboardApp() {
  const [lang, setLang] = useState<Language>('ar');
  const [activeTab, setActiveTab] = useState<PermissionKey>(() => readSavedTab());
  const [standaloneTab, setStandaloneTab] = useState<'custom_bot' | 'owner_panel' | null>(() => {
    const savedGuild = readSavedGuildId();
    if (savedGuild) return null;
    const savedTab = readSavedTab();
    if (savedTab === 'custom_bot' || savedTab === 'owner_panel') return savedTab;
    return null;
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionToken, setSessionToken] = useState<string>(() => {
    const fromHash = consumeHashAuthToken();
    if (fromHash) {
      writeSavedSessionToken(fromHash);
      return fromHash;
    }
    return readSavedSessionToken();
  });
  const [userSession, setUserSession] = useState<DiscordUserSession | null>(null);
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  const [guilds, setGuilds] = useState<DiscordGuildSummary[]>([]);
  const [guildsLoading, setGuildsLoading] = useState(false);
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(() => readSavedGuildId());
  const [guildResources, setGuildResources] = useState<GuildResources>(EMPTY_RESOURCES);

  const [config, setConfig] = useState<GuildConfig>(() => createDefaultGuildConfig('', '', ''));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [roles, setRoles] = useState<RolePermissionRule[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastCampaign[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<AuditLogEntry[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const authCompletedRef = useRef(false);
  const aiCommandAbortRef = useRef<AbortController | null>(null);
  const loadedGuildIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);

  const pushToast = useCallback((type: ToastNotice['type'], text: string) => {
    const id = `toast_${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TAB_KEY, activeTab);
    } catch {
      // ignore
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      if (selectedGuildId) {
        window.localStorage.setItem(STORAGE_GUILD_KEY, selectedGuildId);
      } else {
        window.localStorage.removeItem(STORAGE_GUILD_KEY);
      }
    } catch {
      // ignore
    }
  }, [selectedGuildId]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const apiFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (sessionToken) {
        headers.set('Authorization', `Bearer ${sessionToken}`);
      }
      return fetch(url, { ...init, headers, credentials: 'include' });
    },
    [sessionToken]
  );

  const syncSessionCookie = useCallback(async (token: string) => {
    if (!token) return;
    await fetch('/api/auth/session-cookie', {
      method: 'POST',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
    }).catch(() => undefined);
  }, []);

  const completeDiscordLogin = useCallback(
    (token: string, user: DiscordUserSession) => {
      authCompletedRef.current = true;
      setSessionToken(token || '');
      writeSavedSessionToken(token || '');
      setUserSession(user);
      if (token) {
        void syncSessionCookie(token);
      }
      pushToast('success', lang === 'ar' ? 'تم تسجيل الدخول عبر الديسكورد' : 'Signed in with Discord');
    },
    [lang, pushToast, syncSessionCookie]
  );

  // Initial auth probe (runs once on mount) + Firebase Auth listener
  useEffect(() => {
    void testConnection();
    const initialToken = sessionToken;
    const headers: Record<string, string> = {};
    if (initialToken) {
      headers.Authorization = `Bearer ${initialToken}`;
    }
    fetch('/api/auth/me', { credentials: 'include', headers })
      .then((r) => r.json())
      .then((data: {
        authenticated: boolean;
        token?: string;
        user: DiscordUserSession | null;
        discordOAuthConfigured: boolean;
      }) => {
        setOauthConfigured(data.discordOAuthConfigured);
        if (authCompletedRef.current) return;
        if (data.authenticated && data.user) {
          authCompletedRef.current = true;
          const activeTok = data.token || initialToken || '';
          setSessionToken(activeTok);
          writeSavedSessionToken(activeTok);
          setUserSession(data.user);
          if (initialToken && activeTok) {
            void syncSessionCookie(activeTok);
          }
        } else {
          setSessionToken('');
          writeSavedSessionToken('');
          setUserSession(null);
        }
      })
      .catch(() => undefined);

    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsubAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (firebaseUser) {
      void ensureUserProfile(lang);
    }
  }, [firebaseUser, lang]);

  // Listen for Discord OAuth2 popup postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin;
      let validOrigin = origin === window.location.origin;
      if (!validOrigin) {
        try {
          const host = new URL(origin).hostname;
          validOrigin =
            host === 'zyro-bot.ai.studio' ||
            host.endsWith('.ai.studio') ||
            host.endsWith('.run.app') ||
            host === 'localhost' ||
            host === '127.0.0.1';
        } catch {
          validOrigin = false;
        }
      }
      if (!validOrigin) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const { token, user } = event.data as { token: string; user: DiscordUserSession };
        if (token && user) {
          completeDiscordLogin(token, user);
        }
      } else if (event.data?.type === 'OAUTH_AUTH_WAKEUP') {
        window.dispatchEvent(new CustomEvent('zyro-oauth-wakeup'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [completeDiscordLogin]);

  const loadGuilds = useCallback(
    async (refresh = false) => {
      if (!userSession) return;
      setGuildsLoading(true);
      try {
        const res = await apiFetch(`/api/discord/guilds${refresh ? '?refresh=1' : ''}`);
        if (res.ok) {
          const data = (await res.json()) as { guilds: DiscordGuildSummary[] };
          setGuilds(data.guilds || []);
        }
      } finally {
        setGuildsLoading(false);
      }
    },
    [apiFetch, userSession]
  );

  useEffect(() => {
    if (userSession) {
      void loadGuilds(false);
    }
  }, [loadGuilds, userSession]);

  const activeGuild = useMemo(
    () => guilds.find((g) => g.id === selectedGuildId && g.botInGuild) || null,
    [guilds, selectedGuildId]
  );

  const activeGuildId = activeGuild?.id || null;
  const activeGuildName = activeGuild?.name || '';
  const userId = userSession?.id || null;

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  const ensureMediaForConfig = useCallback(
    async (cfg: GuildConfig) => {
      const files = collectMediaFilesFromConfig(cfg);
      if (files.length === 0) return;
      await apiFetch('/api/media/ensure', {
        method: 'POST',
        body: JSON.stringify({ files }),
      }).catch(() => undefined);
    },
    [apiFetch]
  );

  // Load guild resources + config only when selected activeGuildId or userId changes (never overwrite unsaved local edits when firebaseUser resolves)
  useEffect(() => {
    if (!userId || !activeGuildId) return;
    let cancelled = false;
    let unsubs: Array<() => void> = [];
    const sameGuildAlreadyLoaded = loadedGuildIdRef.current === activeGuildId;

    void (async () => {
      if (sameGuildAlreadyLoaded && dirtyRef.current) {
        if (firebaseUser) {
          unsubs = subscribeGuildSubcollections(activeGuildId, {
            onLogs: setLogs,
            onRoles: setRoles,
            onBroadcasts: setBroadcasts,
          });
        }
        return;
      }

      const [resResp, cfgResp] = await Promise.all([
        apiFetch(`/api/discord/guilds/${activeGuildId}/resources`),
        apiFetch(`/api/discord/guilds/${activeGuildId}/config`),
      ]);

      if (cancelled) return;

      if (resResp.status === 401 || cfgResp.status === 401) {
        authCompletedRef.current = false;
        setSessionToken('');
        writeSavedSessionToken('');
        setUserSession(null);
        pushToast(
          'warning',
          lang === 'ar' ? 'انتهت الجلسة، سجل الدخول مجدداً للمتابعة.' : 'Session expired, please sign in again.'
        );
        return;
      }

      const resResult = resResp.ok ? ((await resResp.json()) as GuildResources) : EMPTY_RESOURCES;
      const cfgResult = cfgResp.ok ? ((await cfgResp.json()) as { config: GuildConfig | null }) : { config: null };

      if (cancelled) return;
      setGuildResources(resResult || EMPTY_RESOURCES);

      let nextConfig: GuildConfig | null = cfgResult.config;
      if (firebaseUser) {
        const fbConfig = await loadOrCreateGuildInFirestore(activeGuildId, activeGuildName);
        if (!cancelled && fbConfig) {
          nextConfig = nextConfig ? mergeGuildConfigsDeep(fbConfig, nextConfig) : fbConfig;
        }
        unsubs = subscribeGuildSubcollections(activeGuildId, {
          onLogs: setLogs,
          onRoles: setRoles,
          onBroadcasts: setBroadcasts,
        });
      }

      const cachedLocal = readCachedGuildConfig(activeGuildId);
      const baseDefault = createDefaultGuildConfig(
        activeGuildId,
        activeGuildName,
        firebaseUser?.uid || userId
      );

      let resolvedConfig: GuildConfig;
      let shouldRestoreToServer = false;

      if (cachedLocal?.updatedAt) {
        const localTime = Date.parse(cachedLocal.updatedAt) || 0;
        const serverTime = nextConfig?.updatedAt ? Date.parse(nextConfig.updatedAt) || 0 : 0;
        if (!nextConfig || !nextConfig.updatedAt || localTime > serverTime) {
          resolvedConfig = mergeGuildConfigsDeep(baseDefault, {
            ...cachedLocal,
            guildId: activeGuildId,
            name: activeGuildName,
          });
          shouldRestoreToServer = true;
        } else {
          resolvedConfig = mergeGuildConfigsDeep(baseDefault, nextConfig);
        }
      } else {
        resolvedConfig = nextConfig ? mergeGuildConfigsDeep(baseDefault, nextConfig) : baseDefault;
      }

      if (!cancelled) {
        await ensureMediaForConfig(resolvedConfig);
      }

      if (!cancelled) {
        if (!dirtyRef.current || !sameGuildAlreadyLoaded) {
          loadedGuildIdRef.current = activeGuildId;
          setConfig(resolvedConfig);
          setDirty(false);
          if (resolvedConfig.updatedAt) {
            writeCachedGuildConfig(activeGuildId, resolvedConfig);
          }
        }
      }

      // If container wiped guilds.json while local saved cache survived, automatically restore it to server & bot
      if (shouldRestoreToServer && !cancelled) {
        const syncResp = await apiFetch(`/api/discord/guilds/${activeGuildId}/config`, {
          method: 'POST',
          body: JSON.stringify(resolvedConfig),
        }).catch(() => null);
        if (syncResp?.ok && !cancelled) {
          const synced = (await syncResp.json().catch(() => null)) as { config?: GuildConfig } | null;
          if (synced?.config && !dirtyRef.current) {
            setConfig(synced.config);
            writeCachedGuildConfig(activeGuildId, synced.config);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGuildId, userId, firebaseUser]);

  // Real-time SSE events stream for the selected server
  useEffect(() => {
    if (!userSession || !activeGuildId) return;
    const params = new URLSearchParams({ guildId: activeGuildId });
    if (sessionToken) params.set('token', sessionToken);
    const es = new EventSource(`/api/events/stream?${params.toString()}`);
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as AuditLogEntry & { type?: string };
        if (parsed.type === 'CONNECTED' || !parsed.eventType) return;
        setLiveAlerts((prev) => [parsed, ...prev.slice(0, 24)]);
        setLogs((prev) => [parsed, ...prev]);
      } catch {
        // ignore keepalive
      }
    };
    return () => es.close();
  }, [activeGuildId, sessionToken, userSession]);

  const handleChangeConfig = (patch: Partial<GuildConfig>) => {
    setConfig((prev) => mergeGuildConfigsDeep(prev, patch));
    setDirty(true);
  };

  const handleSaveConfig = async () => {
    if (!activeGuild) return;
    setSaving(true);
    try {
      const payload: GuildConfig = {
        ...config,
        guildId: activeGuild.id,
        name: activeGuild.name,
        updatedAt: new Date().toISOString(),
      };
      await ensureMediaForConfig(payload);
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/config`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Save failed');
      }
      const data = (await res.json().catch(() => ({}))) as { config?: GuildConfig };
      const savedConfig = data.config || payload;
      setConfig(savedConfig);
      writeCachedGuildConfig(activeGuild.id, savedConfig);
      if (firebaseUser) {
        await saveGuildConfigToFirestore(savedConfig);
      }
      setDirty(false);
      pushToast('success', t(lang, 'savedOk'));
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error && err.message
          ? err.message
          : lang === 'ar'
            ? 'تعذر حفظ التعديلات'
            : 'Failed to save changes'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUploadGeneralImage = useCallback(
    async (file: File): Promise<string | null> => {
      if (file.size > 8 * 1024 * 1024) {
        pushToast(
          'error',
          lang === 'ar' ? 'حجم الصورة يتجاوز الحد الأقصى (8 ميجابايت).' : 'Image exceeds 8MB limit.'
        );
        return null;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('File read error'));
          reader.readAsDataURL(file);
        });
        const res = await apiFetch('/api/uploads/image', {
          method: 'POST',
          body: JSON.stringify({ dataUrl }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          pushToast('error', err.error || (lang === 'ar' ? 'تعذر رفع الصورة' : 'Image upload failed'));
          return null;
        }
        const data = (await res.json()) as { url: string };
        cacheUploadedMedia(data.url, dataUrl);
        pushToast('success', lang === 'ar' ? 'تم رفع الصورة' : 'Image uploaded');
        return data.url;
      } catch {
        pushToast('error', lang === 'ar' ? 'تعذر رفع الصورة' : 'Image upload failed');
        return null;
      }
    },
    [apiFetch, lang, pushToast]
  );

  const handleUploadBanner = async (file: File): Promise<string | null> => {
    if (!activeGuild) return null;
    if (file.size > 8 * 1024 * 1024) {
      pushToast(
        'error',
        lang === 'ar' ? 'حجم الصورة يتجاوز الحد الأقصى (8 ميجابايت).' : 'Image exceeds 8MB limit.'
      );
      return null;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/upload-banner`, {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      if (!res.ok) {
        let msg = lang === 'ar' ? `فشل الرفع (${res.status})` : `Upload failed (${res.status})`;
        try {
          const err = (await res.json()) as { error?: string };
          if (err.error) msg = err.error;
        } catch {
          // non-JSON response
        }
        pushToast('error', msg);
        return null;
      }
      const data = (await res.json()) as { url: string };
      cacheUploadedMedia(data.url, dataUrl);
      pushToast('success', lang === 'ar' ? 'تم رفع صورة البنر' : 'Banner uploaded');
      return data.url;
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error && err.message
          ? err.message
          : lang === 'ar'
            ? 'تعذر رفع الصورة'
            : 'Image upload failed'
      );
      return null;
    }
  };

  useEffect(() => {
    return () => {
      aiCommandAbortRef.current?.abort('unmount');
      aiCommandAbortRef.current = null;
    };
  }, [activeGuildId]);

  const handleGenerateAiCommand = async (
    prompt: string
  ): Promise<{ batch?: AiCommandBatchResult; error?: string; cancelled?: boolean }> => {
    if (!activeGuild) return { error: lang === 'ar' ? 'اختر سيرفراً أولاً.' : 'Select a server first.' };
    if (aiCommandAbortRef.current) {
      aiCommandAbortRef.current.abort('superseded');
    }
    const controller = new AbortController();
    aiCommandAbortRef.current = controller;
    const timer = setTimeout(() => controller.abort('timeout'), 32000);
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/ai-command`, {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          prompt,
          currentCustomCommands: config.customCommands || [],
          enabledCommands: config.enabledCommands || [],
          commandOverrides: config.commandOverrides || {},
          prefix: config.prefix || '!',
        }),
      });
      if (aiCommandAbortRef.current !== controller || controller.signal.aborted) {
        return { cancelled: true };
      }
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = err.error || (lang === 'ar' ? 'تعذر تنفيذ طلب الذكاء الاصطناعي' : 'AI request failed');
        pushToast('error', msg);
        return { error: msg };
      }
      const data = (await res.json()) as { batch: AiCommandBatchResult };
      if (aiCommandAbortRef.current !== controller || controller.signal.aborted) {
        return { cancelled: true };
      }
      if (data.batch.updatedConfig) {
        setConfig(data.batch.updatedConfig);
        writeCachedGuildConfig(activeGuild.id, data.batch.updatedConfig);
        setDirty(false);
        if (firebaseUser) {
          void saveGuildConfigToFirestore(data.batch.updatedConfig).catch(() => undefined);
        }
      }
      pushToast(
        'success',
        data.batch.summary ||
          (lang === 'ar'
            ? 'تم تنفيذ وحفظ التعديلات على الأوامر فوراً'
            : 'Commands updated and synced immediately')
      );
      return { batch: data.batch };
    } catch (err) {
      const reason = controller.signal.reason;
      if (reason === 'superseded' || reason === 'unmount') {
        return { cancelled: true };
      }
      const timedOut = reason === 'timeout' || (err instanceof DOMException && err.name === 'AbortError');
      const msg = timedOut
        ? lang === 'ar'
          ? 'استغرق الطلب وقتاً طويلاً، حاول مرة أخرى.'
          : 'Request timed out, please try again.'
        : lang === 'ar'
          ? 'تعذر الاتصال بالخادم'
          : 'Server request failed';
      pushToast('error', msg);
      return { error: msg };
    } finally {
      clearTimeout(timer);
      if (aiCommandAbortRef.current === controller) {
        aiCommandAbortRef.current = null;
      }
    }
  };

  const handlePublishTicketPanel = async () => {
    if (!activeGuild) return;
    const payload: GuildConfig = {
      ...config,
      guildId: activeGuild.id,
      name: activeGuild.name,
      updatedAt: new Date().toISOString(),
    };
    try {
      await ensureMediaForConfig(payload);
      if (firebaseUser) {
        await saveGuildConfigToFirestore(payload);
      }
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/ticket-panel/publish`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        pushToast('error', err.error || 'Publish failed');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { config?: GuildConfig };
      const savedConfig = data.config || payload;
      setConfig(savedConfig);
      writeCachedGuildConfig(activeGuild.id, savedConfig);
      setDirty(false);
      pushToast('success', t(lang, 'panelPublishedOk'));
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر إرسال البانل للديسكورد' : 'Failed to publish ticket panel');
    }
  };

  const handlePublishRulesPanel = async () => {
    if (!activeGuild) return;
    const payload: GuildConfig = {
      ...config,
      guildId: activeGuild.id,
      name: activeGuild.name,
      updatedAt: new Date().toISOString(),
    };
    try {
      await ensureMediaForConfig(payload);
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/rules/publish`, {
        method: 'POST',
        body: JSON.stringify({ rulesPanel: payload.rulesPanel }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        pushToast('error', err.error || (lang === 'ar' ? 'تعذر نشر القوانين' : 'Publish failed'));
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { config?: GuildConfig };
      const savedConfig = data.config || payload;
      setConfig(savedConfig);
      writeCachedGuildConfig(activeGuild.id, savedConfig);
      if (firebaseUser) {
        await saveGuildConfigToFirestore(savedConfig).catch(() => undefined);
      }
      setDirty(false);
      pushToast(
        'success',
        lang === 'ar' ? 'تم نشر القوانين في الروم المحدد بنجاح' : 'Server rules embed published to Discord'
      );
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر نشر القوانين للديسكورد' : 'Failed to publish rules embed');
    }
  };

  const handleSendBroadcast = async (payload: {
    title: string;
    message: string;
    targetType: 'all' | 'role' | 'channel';
    targetId?: string;
    targetLabel: string;
  }) => {
    if (!activeGuild) return;
    const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/broadcast`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      pushToast('error', err.error || 'Broadcast failed');
      return;
    }
    const data = (await res.json()) as { sentCount: number };
    const sentCount = data.sentCount || 1;
    if (firebaseUser) {
      await addBroadcastToFirestore(activeGuild.id, {
        title: payload.title,
        message: payload.message,
        targetType: payload.targetType,
        targetLabel: payload.targetLabel,
        sentCount,
        status: 'sent',
      });
    } else {
      setBroadcasts((prev) => [
        {
          id: `bc_${Date.now()}`,
          guildId: activeGuild.id,
          ownerUid: userSession?.id || 'admin',
          title: payload.title,
          message: payload.message,
          targetType: payload.targetType,
          targetLabel: payload.targetLabel,
          sentCount,
          status: 'sent',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    pushToast('success', lang === 'ar' ? 'تم إرسال البرودكاست بنجاح' : 'Broadcast sent');
  };

  const handleSaveRole = async (role: Omit<RolePermissionRule, 'guildId' | 'ownerUid' | 'updatedAt'>) => {
    if (!activeGuild) return;
    if (firebaseUser) {
      await saveRolePermissionToFirestore(activeGuild.id, role);
    } else {
      setRoles((prev) => {
        const exists = prev.some((r) => r.id === role.id);
        const item: RolePermissionRule = {
          ...role,
          guildId: activeGuild.id,
          ownerUid: userSession?.id || 'admin',
          updatedAt: new Date().toISOString(),
        };
        return exists ? prev.map((r) => (r.id === role.id ? item : r)) : [...prev, item];
      });
    }
    pushToast('success', lang === 'ar' ? 'تم تحديث صلاحيات الرتبة' : 'Role updated');
  };

  const handleDeleteRole = async (roleId: string) => {
    if (!activeGuild) return;
    if (firebaseUser) {
      await deleteRolePermissionFromFirestore(activeGuild.id, roleId);
    } else {
      setRoles((prev) => prev.filter((r) => r.id !== roleId));
    }
  };

  const handleAiWelcomeLayout = async (
    prompt: string,
    currentLayout: WelcomeCardLayout
  ): Promise<{ layout?: WelcomeCardLayout; error?: string }> => {
    if (!activeGuild) return { error: lang === 'ar' ? 'اختر سيرفراً أولاً.' : 'Select a server first.' };
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/ai-welcome-layout`, {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          currentLayout,
          backgroundUrl: currentLayout.backgroundUrl,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        const msg =
          err.error || (lang === 'ar' ? 'تعذر تعديل الصورة بالذكاء الاصطناعي' : 'AI layout update failed');
        pushToast('error', msg);
        return { error: msg };
      }
      const data = (await res.json()) as { layout: WelcomeCardLayout };
      setDirty(true);
      pushToast('success', lang === 'ar' ? 'تم ضبط تصميم الترحيب بالذكاء الاصطناعي' : 'AI welcome layout applied');
      return { layout: data.layout };
    } catch {
      const msg = lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Server request failed';
      pushToast('error', msg);
      return { error: msg };
    }
  };

  const handlePreviewWelcomeCard = async (layout: WelcomeCardLayout): Promise<string | null> => {
    if (!activeGuild) return null;
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/welcome-preview`, {
        method: 'POST',
        body: JSON.stringify({ layout }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        pushToast('error', err.error || (lang === 'ar' ? 'تعذر معاينة البطاقة' : 'Preview failed'));
        return null;
      }
      const data = (await res.json()) as { imageDataUrl: string };
      return data.imageDataUrl;
    } catch {
      return null;
    }
  };

  const handleSyncAutoRoleExisting = async (roleIds: string[]) => {
    if (!activeGuild) return {};
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/autorole/sync-existing`, {
        method: 'POST',
        body: JSON.stringify({ roleIds }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; updatedCount?: number; error?: string };
      if (!res.ok) {
        pushToast('error', data.error || 'Sync failed');
        return {};
      }
      pushToast(
        'success',
        lang === 'ar'
          ? `تم توزيع الرتب على ${data.updatedCount || 0} عضو بنجاح`
          : `Synced roles for ${data.updatedCount || 0} members`
      );
      return data;
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر توزيع الرتب' : 'Sync failed');
      return {};
    }
  };

  const handlePublishSelfRolePanel = async (autoRole: AutoRoleSettings) => {
    if (!activeGuild) return {};
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/autorole/publish-panel`, {
        method: 'POST',
        body: JSON.stringify({ autoRole }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; config?: GuildConfig; error?: string };
      if (!res.ok) {
        pushToast('error', data.error || 'Publish failed');
        return {};
      }
      if (data.config) {
        setConfig(data.config);
        writeCachedGuildConfig(activeGuild.id, data.config);
        setDirty(false);
      }
      pushToast('success', lang === 'ar' ? 'تم نشر بانل الرتب في الديسكورد' : 'Self-role panel published');
      return data;
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر نشر بانل الرتب' : 'Publish failed');
      return {};
    }
  };

  const handleAutoSetupTempVoice = async (tempVoice: TempVoiceSettings) => {
    if (!activeGuild) return {};
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/temp-voice/setup`, {
        method: 'POST',
        body: JSON.stringify({ tempVoice }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; config?: GuildConfig; error?: string };
      if (!res.ok) {
        pushToast('error', data.error || 'Setup failed');
        return {};
      }
      if (data.config) {
        setConfig(data.config);
        writeCachedGuildConfig(activeGuild.id, data.config);
        setDirty(false);
        if (firebaseUser) await saveGuildConfigToFirestore(data.config);
      }
      const resResp = await apiFetch(`/api/discord/guilds/${activeGuild.id}/resources`);
      if (resResp.ok) {
        setGuildResources((await resResp.json()) as GuildResources);
      }
      pushToast('success', lang === 'ar' ? 'تم إنشاء روم الإنشاء وتفعيله بنجاح' : 'Temp voice creator channel ready');
      return data;
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر تجهيز الروم الصوتي' : 'Setup failed');
      return {};
    }
  };

  const handleGenerateColorPaletteImage = async (
    items: ColorRoleOption[],
    title?: string
  ): Promise<string | null> => {
    if (!activeGuild) return null;
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/colors/generate-image`, {
        method: 'POST',
        body: JSON.stringify({ items, title }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        pushToast('error', data.error || 'Failed to generate image');
        return null;
      }
      pushToast('success', lang === 'ar' ? 'تم توليد صورة الألوان المرقمة' : 'Color palette image generated');
      return data.url;
    } catch {
      return null;
    }
  };

  const handleSyncColorRoles = async (colors: ColorsSettings) => {
    if (!activeGuild) return {};
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/colors/sync-roles`, {
        method: 'POST',
        body: JSON.stringify({ colors }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        createdCount?: number;
        updatedCount?: number;
        config?: GuildConfig;
        error?: string;
      };
      if (!res.ok) {
        pushToast('error', data.error || 'Color sync failed');
        return {};
      }
      if (data.config) {
        setConfig(data.config);
        writeCachedGuildConfig(activeGuild.id, data.config);
        setDirty(false);
        if (firebaseUser) await saveGuildConfigToFirestore(data.config);
      }
      const resResp = await apiFetch(`/api/discord/guilds/${activeGuild.id}/resources`);
      if (resResp.ok) {
        setGuildResources((await resResp.json()) as GuildResources);
      }
      pushToast(
        'success',
        lang === 'ar'
          ? `تمت مزامنة الرتب (إنشاء: ${data.createdCount || 0}، تحديث: ${data.updatedCount || 0})`
          : `Color roles synced (${data.createdCount || 0} created, ${data.updatedCount || 0} updated)`
      );
      return data;
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر إنشاء رتب الألوان' : 'Color sync failed');
      return {};
    }
  };

  const handlePublishColorsPanel = async (colors: ColorsSettings) => {
    if (!activeGuild) return {};
    try {
      const res = await apiFetch(`/api/discord/guilds/${activeGuild.id}/colors/publish`, {
        method: 'POST',
        body: JSON.stringify({ colors }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; config?: GuildConfig; error?: string };
      if (!res.ok) {
        pushToast('error', data.error || 'Publish failed');
        return {};
      }
      if (data.config) {
        setConfig(data.config);
        writeCachedGuildConfig(activeGuild.id, data.config);
        setDirty(false);
        if (firebaseUser) await saveGuildConfigToFirestore(data.config);
      }
      pushToast('success', lang === 'ar' ? 'تم نشر لوحة الألوان في الديسكورد' : 'Colors panel published');
      return data;
    } catch {
      pushToast('error', lang === 'ar' ? 'تعذر نشر لوحة الألوان' : 'Publish failed');
      return {};
    }
  };

  const handleLogout = async () => {
    authCompletedRef.current = false;
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    if (firebaseUser) {
      await signOutFirebase().catch(() => undefined);
    }
    try {
      window.localStorage.removeItem(STORAGE_GUILD_KEY);
      window.localStorage.removeItem(STORAGE_TAB_KEY);
    } catch {
      // ignore
    }
    writeSavedSessionToken('');
    setSessionToken('');
    setUserSession(null);
    setStandaloneTab(null);
    setSelectedGuildId(null);
    setGuilds([]);
  };

  const allowedTabs = useMemo(
    () => (userSession?.isSiteOwner ? [...ALL_TABS, 'owner_panel' as PermissionKey] : ALL_TABS),
    [userSession?.isSiteOwner]
  );

  useEffect(() => {
    if (userSession && !userSession.isSiteOwner) {
      if (activeTab === 'owner_panel') setActiveTab('overview');
      if (standaloneTab === 'owner_panel') setStandaloneTab(null);
    }
  }, [activeTab, standaloneTab, userSession]);

  const handleOpenGuildFromOwner = useCallback(
    (guildId: string) => {
      setStandaloneTab(null);
      setSelectedGuildId(guildId);
      setActiveTab('overview');
      if (!guilds.some((g) => g.id === guildId && g.botInGuild)) {
        void loadGuilds(true);
      }
    },
    [guilds, loadGuilds]
  );

  if (!userSession) {
    return (
      <AuthGate
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
        oauthConfigured={oauthConfigured}
        onAuthSuccess={completeDiscordLogin}
      />
    );
  }

  if (!activeGuild && !standaloneTab) {
    return (
      <GuildSelectorView
        lang={lang}
        user={userSession}
        guilds={guilds}
        loading={guildsLoading}
        onRefresh={() => loadGuilds(true)}
        onSelectGuild={(id) => {
          setStandaloneTab(null);
          setSelectedGuildId(id);
          setActiveTab('overview');
        }}
        onOpenCustomBots={() => {
          setStandaloneTab('custom_bot');
          setActiveTab('custom_bot');
        }}
        onOpenOwnerPanel={
          userSession.isSiteOwner
            ? () => {
                setStandaloneTab('owner_panel');
                setActiveTab('owner_panel');
              }
            : undefined
        }
        onLogout={handleLogout}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
      />
    );
  }

  const effectiveTab: PermissionKey = activeGuild
    ? activeTab
    : standaloneTab === 'owner_panel' && userSession.isSiteOwner
      ? 'owner_panel'
      : 'custom_bot';

  return (
    <div className="min-h-dvh bg-[#08070F] text-slate-100 flex flex-col">
      <Sidebar
        lang={lang}
        activeTab={effectiveTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (!activeGuild && (tab === 'custom_bot' || tab === 'owner_panel')) {
            setStandaloneTab(tab);
          }
        }}
        allowedTabs={allowedTabs}
        user={userSession}
        activeGuild={activeGuild}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onSwitchGuildView={() => {
          setStandaloneTab(null);
          setSelectedGuildId(null);
        }}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
        onLogout={() => void handleLogout()}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          lang={lang}
          activeTab={effectiveTab}
          guildName={activeGuild?.name}
          onOpenMenu={() => setMenuOpen(true)}
          onSaveConfig={handleSaveConfig}
          saving={saving}
          dirty={dirty}
          liveAlerts={liveAlerts}
          onClearAlerts={() => setLiveAlerts([])}
        />

        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 max-w-6xl w-full mx-auto min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={effectiveTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {effectiveTab === 'overview' && activeGuild && (
                <OverviewView
                  lang={lang}
                  guild={activeGuild}
                  config={config}
                  resources={guildResources}
                  logs={logs}
                  onNavigate={setActiveTab}
                  isSiteOwner={Boolean(userSession.isSiteOwner)}
                />
              )}
              {effectiveTab === 'tickets' && activeGuild && (
                <TicketsView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                  onPublishPanel={handlePublishTicketPanel}
                />
              )}
              {effectiveTab === 'welcome' && activeGuild && (
                <WelcomeView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                  onAiWelcomeLayout={handleAiWelcomeLayout}
                  onPreviewWelcomeCard={handlePreviewWelcomeCard}
                />
              )}
              {effectiveTab === 'auto_role' && activeGuild && (
                <AutoRoleView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onSyncExisting={handleSyncAutoRoleExisting}
                  onPublishSelfRolePanel={handlePublishSelfRolePanel}
                />
              )}
              {effectiveTab === 'temp_voice' && activeGuild && (
                <TempVoiceView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onAutoSetupTempVoice={handleAutoSetupTempVoice}
                />
              )}
              {effectiveTab === 'colors' && activeGuild && (
                <ColorsView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                  onGeneratePaletteImage={handleGenerateColorPaletteImage}
                  onSyncColorRoles={handleSyncColorRoles}
                  onPublishColors={handlePublishColorsPanel}
                />
              )}
              {effectiveTab === 'levels' && activeGuild && (
                <LevelsView
                  lang={lang}
                  guildId={activeGuild.id}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                  apiFetch={apiFetch}
                  onToast={pushToast}
                />
              )}
              {effectiveTab === 'credits' && activeGuild && (
                <CreditsView
                  lang={lang}
                  guildId={activeGuild.id}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                  apiFetch={apiFetch}
                  onToast={pushToast}
                />
              )}
              {effectiveTab === 'say' && activeGuild && (
                <SayView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                />
              )}
              {effectiveTab === 'rules' && activeGuild && (
                <RulesView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                  onPublishRules={handlePublishRulesPanel}
                />
              )}
              {effectiveTab === 'protection' && activeGuild && (
                <ProtectionView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                />
              )}
              {effectiveTab === 'broadcast' && activeGuild && (
                <BroadcastView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  campaigns={broadcasts}
                  onChangeConfig={handleChangeConfig}
                  onSendBroadcast={handleSendBroadcast}
                />
              )}
              {effectiveTab === 'auto_send' && activeGuild && (
                <AutoSendView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onUploadBanner={handleUploadBanner}
                />
              )}
              {effectiveTab === 'commands' && activeGuild && (
                <CommandsView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  onGenerateAiCommand={handleGenerateAiCommand}
                  onSaveConfig={handleSaveConfig}
                  saving={saving}
                />
              )}
              {effectiveTab === 'logs' && activeGuild && (
                <LogsAlertsView
                  lang={lang}
                  config={config}
                  resources={guildResources}
                  onChangeConfig={handleChangeConfig}
                  logs={logs}
                />
              )}
              {effectiveTab === 'roles' && activeGuild && (
                <RolesView
                  lang={lang}
                  resources={guildResources}
                  roles={roles}
                  onSaveRole={handleSaveRole}
                  onDeleteRole={handleDeleteRole}
                />
              )}
              {effectiveTab === 'custom_bot' && (
                <CustomBotView
                  lang={lang}
                  apiFetch={apiFetch}
                  onToast={pushToast}
                  onUploadImage={handleUploadGeneralImage}
                />
              )}
              {effectiveTab === 'owner_panel' && userSession.isSiteOwner && (
                <OwnerPanelView
                  lang={lang}
                  apiFetch={apiFetch}
                  onToast={pushToast}
                  onUploadImage={handleUploadGeneralImage}
                  onOpenGuildDashboard={handleOpenGuildFromOwner}
                  onOpenCustomBotsTab={() => {
                    if (activeGuild) {
                      setActiveTab('custom_bot');
                    } else {
                      setStandaloneTab('custom_bot');
                      setActiveTab('custom_bot');
                    }
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Animated Toast Stack */}
      <div className="fixed bottom-4 end-3 sm:end-5 z-50 space-y-2 max-w-[calc(100vw-1.5rem)] sm:max-w-sm">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`px-4 py-2.5 rounded-lg border text-xs font-medium shadow-xl ${
                toast.type === 'error'
                  ? 'bg-red-950/95 border-red-800 text-red-100'
                  : toast.type === 'warning'
                    ? 'bg-amber-950/95 border-amber-800 text-amber-100'
                    : toast.type === 'success'
                      ? 'bg-emerald-950/95 border-emerald-800 text-emerald-100'
                      : 'bg-[#12101E] border-purple-900 text-slate-100'
              }`}
            >
              {toast.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
