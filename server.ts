import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  ActionRowBuilder,
  ActivityType,
  AttachmentBuilder,
  AuditLogEvent,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  ModalBuilder,
  OverwriteType,
  PermissionFlagsBits,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  type ButtonInteraction,
  type Guild,
  type GuildMember,
  type Message,
  type PresenceStatusData,
  type StringSelectMenuInteraction,
  type TextBasedChannel,
  type User,
  type VoiceChannel,
  type VoiceState,
} from 'discord.js';
import type {
  AutoRoleSettings,
  BotActivityType,
  BotPresenceConfig,
  BotPresenceStatus,
  ColorRoleOption,
  ColorsSettings,
  CommandRequiredPermission,
  CreditTransactionRecord,
  CreditsSettings,
  CustomCommand,
  CustomCommandActionType,
  DiscordChannelItem,
  DiscordEmojiItem,
  DiscordGuildSummary,
  DiscordRoleItem,
  GuildConfig,
  GuildProLicense,
  HostedBotSummary,
  LevelsSettings,
  LogSeverity,
  MainBotAdminView,
  MemberEconomyRecord,
  MembershipOrder,
  MembershipSettings,
  NameInputMode,
  OwnerGuildMemberOption,
  OwnerOverviewResponse,
  OwnerServerEntry,
  PlatformSettings,
  ProPlanTierId,
  RulesPanelSettings,
  SaySettings,
  TempVoiceSettings,
  TicketPanelDisplayMode,
  TicketSection,
  WelcomeCardLayout,
} from './src/types';
import {
  ZYRO_PRO_PLANS,
  createDefaultAutoRoleSettings,
  createDefaultBotPresence,
  createDefaultColorsSettings,
  createDefaultCreditsSettings,
  createDefaultGuildConfig,
  createDefaultLevelsSettings,
  createDefaultMembershipSettings,
  createDefaultRulesPanelSettings,
  createDefaultSaySettings,
  createDefaultTempVoiceSettings,
  createDefaultWelcomeCardLayout,
} from './src/lib/defaults';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const DATA_DIR = path.resolve(__dirname, 'data');
const BANNERS_DIR = path.resolve(DATA_DIR, 'banners');
const CONFIGS_FILE = path.resolve(DATA_DIR, 'guilds.json');
const TICKETS_FILE = path.resolve(DATA_DIR, 'tickets.json');
const MEMBER_ROLES_FILE = path.resolve(DATA_DIR, 'member_roles.json');
const TEMP_VOICES_FILE = path.resolve(DATA_DIR, 'temp_voices.json');
const MEMBERSHIP_ORDERS_FILE = path.resolve(DATA_DIR, 'membership_orders.json');
const PRO_LICENSES_FILE = path.resolve(DATA_DIR, 'pro_licenses.json');
const SESSION_SECRET_FILE = path.resolve(DATA_DIR, '.session_secret');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');
const MAIN_BOT_SETTINGS_FILE = path.resolve(DATA_DIR, 'main_bot_settings.json');
const CUSTOM_BOTS_FILE = path.resolve(DATA_DIR, 'custom_bots.json');
const PLATFORM_SETTINGS_FILE = path.resolve(DATA_DIR, 'platform_settings.json');
const MEMBER_ECONOMY_FILE = path.resolve(DATA_DIR, 'member_economy.json');
const CREDIT_TX_FILE = path.resolve(DATA_DIR, 'credit_transactions.json');
const BAN_EVASION_FILE = path.resolve(DATA_DIR, 'ban_evasion.json');

fs.mkdirSync(BANNERS_DIR, { recursive: true });

function loadOrCreateSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseGeminiJson<T = Record<string, unknown>>(rawText: string | undefined): T {
  let cleaned = (rawText || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(cleaned || '{}') as T;
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return 'خدمة الذكاء الاصطناعي تواجه ضغطاً مؤقتاً حالياً، أعد المحاولة بعد ثوانٍ.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'تم تجاوز حد الطلبات المؤقت للذكاء الاصطناعي، انتظر قليلاً ثم أعد المحاولة.';
  }
  if (lower.includes('api key') || lower.includes('401') || lower.includes('403') || lower.includes('permission_denied')) {
    return 'مفتاح GEMINI_API_KEY غير صالح أو يفتقر للصلاحية المطلوبة.';
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return 'انتهت مهلة الاتصال بخدمة الذكاء الاصطناعي، حاول مرة أخرى.';
  }
  return 'تعذر إتمام طلب الذكاء الاصطناعي حالياً، حاول مرة أخرى.';
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  request: {
    contents: unknown;
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: unknown;
  },
  options?: {
    timeoutMs?: number;
    maxAttempts?: number;
  }
) {
  const timeoutMs = Math.max(4000, options?.timeoutMs ?? 15000);
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ].slice(0, options?.maxAttempts ?? 3);

  let lastErr: unknown = null;
  for (let i = 0; i < attempts.length; i += 1) {
    const { model, thinkingLevel } = attempts[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Gemini request timeout')), timeoutMs);
    try {
      const config: Record<string, unknown> = {
        thinkingConfig: { thinkingLevel },
        abortSignal: controller.signal,
      };
      if (request.systemInstruction) config.systemInstruction = request.systemInstruction;
      if (request.responseMimeType) config.responseMimeType = request.responseMimeType;
      if (request.responseSchema) config.responseSchema = request.responseSchema;

      const result = await Promise.race([
        ai.models.generateContent({
          model,
          contents: request.contents as never,
          config: config as never,
        }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener(
            'abort',
            () => reject(new Error('Gemini request timeout')),
            { once: true }
          );
        }),
      ]);
      return result;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('429') ||
        msg.includes('unavailable') ||
        msg.includes('overloaded') ||
        msg.includes('high demand') ||
        msg.includes('timeout') ||
        msg.includes('aborted') ||
        msg.includes('fetch');
      if (!isTransient && i >= 1) break;
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Gemini request failed');
}

function isAllowedOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    if (u.hostname === 'zyro-bot.ai.studio' || u.hostname.endsWith('.ai.studio')) return true;
    if (u.hostname.endsWith('.run.app')) return true;
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (process.env.APP_URL) {
      const appOrigin = new URL(process.env.APP_URL).origin;
      if (u.origin === appOrigin) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function resolveBaseUrl(requestedOrigin?: string): string {
  if (requestedOrigin && isAllowedOrigin(requestedOrigin)) {
    return requestedOrigin.replace(/\/+$/, '');
  }
  const raw = process.env.APP_URL || `http://localhost:${PORT}`;
  return raw.replace(/\/+$/, '');
}

interface StoredDiscordAuth {
  accessToken: string;
  user: {
    id: string;
    username: string;
    globalName: string;
    avatarUrl?: string;
    roleName: string;
    isSiteOwner?: boolean;
  };
  adminGuildIds: string[];
  adminGuildsRaw: Array<{ id: string; name: string; icon?: string | null }>;
  updatedAt?: string;
}

interface MainBotSettingsRecord {
  presence: BotPresenceConfig;
  encryptedToken?: string;
  tokenLast4?: string;
  username?: string;
  avatarUrl?: string;
  updatedAt?: string;
}

interface HostedBotRecord {
  id: string;
  ownerDiscordId: string;
  ownerUsername: string;
  name: string;
  encryptedToken: string;
  tokenLast4: string;
  enabled: boolean;
  presence: BotPresenceConfig;
  botId?: string;
  botTag?: string;
  avatarUrl?: string;
  guildIds: string[];
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

interface TicketRecord {
  channelId: string;
  guildId: string;
  sectionId: string;
  sectionLabel: string;
  openerId: string;
  openerTag: string;
  supportRoleId: string;
  claimedById?: string;
  claimedByTag?: string;
  createdAt: string;
}

interface TempVoiceRecord {
  channelId: string;
  guildId: string;
  ownerId: string;
  waitingChannelId?: string;
  controlMessageId?: string;
  createdAt: string;
}

interface PendingOAuthFlow {
  pollSecretHash: string;
  origin: string;
  createdAt: number;
  sessionToken?: string;
  user?: StoredDiscordAuth['user'];
}

const SITE_OWNER_USERNAMES = new Set(['00.c0']);

function isSiteOwnerUser(user: { username?: string | null } | null | undefined): boolean {
  if (!user?.username) return false;
  return SITE_OWNER_USERNAMES.has(user.username.trim().toLowerCase());
}

interface BanEvasionRecord {
  userId: string;
  username: string;
  globalName: string;
  avatarHash?: string | null;
  bannedAt: string;
}

interface ChannelSnapshot {
  id: string;
  name: string;
  type: ChannelType;
  parentId: string | null;
  topic?: string | null;
  nsfw?: boolean;
  bitrate?: number;
  userLimit?: number;
  rateLimitPerUser?: number;
  rawPosition?: number;
  overwrites: Array<{ id: string; type: OverwriteType; allow: string; deny: string }>;
}

interface RoleSnapshot {
  id: string;
  name: string;
  color: number;
  hoist: boolean;
  mentionable: boolean;
  permissionsBitfield: string;
  position: number;
}

const sessionStore = new Map<string, StoredDiscordAuth>();
const pendingOAuthFlows = new Map<string, PendingOAuthFlow>();
const guildConfigs = new Map<string, GuildConfig>();
const ticketRecords = new Map<string, TicketRecord>();
const memberSavedRoles = new Map<string, string[]>();
const tempVoiceRecords = new Map<string, TempVoiceRecord>();
const tempVoiceDeleteTimers = new Map<string, NodeJS.Timeout>();
const membershipOrders = new Map<string, MembershipOrder>();
const proLicenses = new Map<string, GuildProLicense>();
const customBotRecords = new Map<string, HostedBotRecord>();
const customBotClients = new Map<string, Client>();
const memberEconomy = new Map<string, MemberEconomyRecord>();
let creditTransactions: CreditTransactionRecord[] = [];
const banEvasionRecords = new Map<string, BanEvasionRecord[]>();
const guildChannelSnapshots = new Map<string, Map<string, ChannelSnapshot>>();
const guildRoleSnapshots = new Map<string, Map<string, RoleSnapshot>>();
const nukeActionLog = new Map<string, number[]>();
const processedMessageIds = new Map<string, number>();
const processedInteractionIds = new Map<string, number>();
const sseClients = new Set<{ res: Response; guildId?: string }>();
const recentMessages = new Map<string, number[]>();
const recentWelcomeJoins = new Map<string, number>();
let discordClient: Client | null = null;

function isIgnorableDiscordError(err: unknown): boolean {
  const code = (err as { code?: number } | null)?.code;
  return code === 10062 || code === 40060 || code === 10008;
}

async function resolveInteractionActor(
  guild: Guild,
  rawMember: unknown,
  userId: string
): Promise<GuildMember | null> {
  const cached = guild.members.cache.get(userId);
  if (cached) return cached;
  if (
    rawMember &&
    typeof rawMember === 'object' &&
    'roles' in rawMember &&
    'permissions' in rawMember &&
    typeof (rawMember as GuildMember).permissions?.has === 'function'
  ) {
    return rawMember as GuildMember;
  }
  return guild.members.fetch(userId).catch(() => null);
}
let mainBotLastError = '';
let mainBotSettings: MainBotSettingsRecord = {
  presence: createDefaultBotPresence(),
};
let platformSettings: PlatformSettings = {
  customBotAccess: 'pro_only',
};

function isValidSnowflake(id: string | undefined | null): id is string {
  return typeof id === 'string' && /^\d{15,22}$/.test(id.trim());
}

function loadPersistedConfigs(): void {
  try {
    if (fs.existsSync(CONFIGS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CONFIGS_FILE, 'utf8')) as Record<string, GuildConfig>;
      for (const [k, v] of Object.entries(raw)) {
        guildConfigs.set(k, v);
      }
    }
  } catch {
    // start with empty map on corrupt file
  }
}

function persistConfigs(): void {
  try {
    const obj: Record<string, GuildConfig> = {};
    for (const [k, v] of guildConfigs.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${CONFIGS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, CONFIGS_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedTickets(): void {
  try {
    if (fs.existsSync(TICKETS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(TICKETS_FILE, 'utf8')) as Record<string, TicketRecord>;
      for (const [k, v] of Object.entries(raw)) {
        ticketRecords.set(k, v);
      }
    }
  } catch {
    // start empty
  }
}

function persistTickets(): void {
  try {
    const obj: Record<string, TicketRecord> = {};
    for (const [k, v] of ticketRecords.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${TICKETS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, TICKETS_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedMemberRoles(): void {
  try {
    if (fs.existsSync(MEMBER_ROLES_FILE)) {
      const raw = JSON.parse(fs.readFileSync(MEMBER_ROLES_FILE, 'utf8')) as Record<string, string[]>;
      for (const [k, v] of Object.entries(raw)) {
        if (Array.isArray(v)) memberSavedRoles.set(k, v);
      }
    }
  } catch {
    // start empty
  }
}

function persistMemberRoles(): void {
  try {
    const obj: Record<string, string[]> = {};
    for (const [k, v] of memberSavedRoles.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${MEMBER_ROLES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, MEMBER_ROLES_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedTempVoices(): void {
  try {
    if (fs.existsSync(TEMP_VOICES_FILE)) {
      const raw = JSON.parse(fs.readFileSync(TEMP_VOICES_FILE, 'utf8')) as Record<string, TempVoiceRecord>;
      for (const [k, v] of Object.entries(raw)) {
        tempVoiceRecords.set(k, v);
      }
    }
  } catch {
    // start empty
  }
}

function persistTempVoices(): void {
  try {
    const obj: Record<string, TempVoiceRecord> = {};
    for (const [k, v] of tempVoiceRecords.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${TEMP_VOICES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, TEMP_VOICES_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedMembershipOrders(): void {
  try {
    if (fs.existsSync(MEMBERSHIP_ORDERS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(MEMBERSHIP_ORDERS_FILE, 'utf8')) as Record<string, MembershipOrder>;
      for (const [k, v] of Object.entries(raw)) {
        if (v && v.id) membershipOrders.set(k, v);
      }
    }
  } catch {
    // start empty
  }
}

function persistMembershipOrders(): void {
  try {
    const obj: Record<string, MembershipOrder> = {};
    for (const [k, v] of membershipOrders.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${MEMBERSHIP_ORDERS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, MEMBERSHIP_ORDERS_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedProLicenses(): void {
  try {
    if (fs.existsSync(PRO_LICENSES_FILE)) {
      const raw = JSON.parse(fs.readFileSync(PRO_LICENSES_FILE, 'utf8')) as Record<string, GuildProLicense>;
      for (const [k, v] of Object.entries(raw)) {
        if (v && v.guildId) proLicenses.set(k, v);
      }
    }
  } catch {
    // start empty
  }
}

function persistProLicenses(): void {
  try {
    const obj: Record<string, GuildProLicense> = {};
    for (const [k, v] of proLicenses.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${PRO_LICENSES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, PRO_LICENSES_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedMemberEconomy(): void {
  try {
    if (fs.existsSync(MEMBER_ECONOMY_FILE)) {
      const raw = JSON.parse(fs.readFileSync(MEMBER_ECONOMY_FILE, 'utf8')) as Record<string, MemberEconomyRecord>;
      for (const [k, v] of Object.entries(raw)) {
        if (v && v.guildId && v.userId) memberEconomy.set(k, v);
      }
    }
  } catch {
    // start empty
  }
}

function persistMemberEconomy(): void {
  try {
    const obj: Record<string, MemberEconomyRecord> = {};
    for (const [k, v] of memberEconomy.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${MEMBER_ECONOMY_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, MEMBER_ECONOMY_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedCreditTransactions(): void {
  try {
    if (fs.existsSync(CREDIT_TX_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CREDIT_TX_FILE, 'utf8'));
      if (Array.isArray(raw)) {
        creditTransactions = raw.slice(0, 3000);
      }
    }
  } catch {
    // start empty
  }
}

function persistCreditTransactions(): void {
  try {
    const tmpFile = `${CREDIT_TX_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(creditTransactions.slice(0, 3000), null, 2), 'utf8');
    fs.renameSync(tmpFile, CREDIT_TX_FILE);
  } catch {
    // non-fatal
  }
}

function getGuildProLicense(guildId: string): GuildProLicense {
  const existing = proLicenses.get(guildId);
  if (existing && existing.active) {
    if (!existing.expiresAt || Date.parse(existing.expiresAt) > Date.now()) {
      return existing;
    }
    const expired: GuildProLicense = {
      guildId,
      active: false,
      planId: 'free',
      planNameAr: 'الباقة المجانية',
      planNameEn: 'Free Plan',
      activatedAt: null,
      expiresAt: null,
      lastOrderId: existing.lastOrderId,
    };
    proLicenses.set(guildId, expired);
    persistProLicenses();
    return expired;
  }
  return {
    guildId,
    active: false,
    planId: 'free',
    planNameAr: 'الباقة المجانية',
    planNameEn: 'Free Plan',
    activatedAt: null,
    expiresAt: null,
  };
}

function loadPersistedBanEvasion(): void {
  try {
    if (fs.existsSync(BAN_EVASION_FILE)) {
      const raw = JSON.parse(fs.readFileSync(BAN_EVASION_FILE, 'utf8')) as Record<string, BanEvasionRecord[]>;
      for (const [k, list] of Object.entries(raw)) {
        if (Array.isArray(list)) banEvasionRecords.set(k, list);
      }
    }
  } catch {
    // start empty
  }
}

function persistBanEvasion(): void {
  try {
    const obj: Record<string, BanEvasionRecord[]> = {};
    for (const [k, v] of banEvasionRecords.entries()) {
      obj[k] = v.slice(0, 500);
    }
    const tmpFile = `${BAN_EVASION_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, BAN_EVASION_FILE);
  } catch {
    // non-fatal
  }
}

function mergeGuildConfigWithDefaults(guildId: string, guildName: string, existing: Partial<GuildConfig>): GuildConfig {
  const base = createDefaultGuildConfig(guildId, guildName, existing.ownerUid || 'bot');
  const rawCredits = { ...createDefaultCreditsSettings(), ...(existing.credits || {}) };
  if (rawCredits.currencyName === 'كوين') {
    rawCredits.currencyName = 'كوينز';
  }
  const rawLevels = {
    ...createDefaultLevelsSettings(),
    ...(existing.levels || {}),
    ignoredChannelIds: Array.isArray(existing.levels?.ignoredChannelIds)
      ? existing.levels!.ignoredChannelIds
      : [],
    ignoredRoleIds: Array.isArray(existing.levels?.ignoredRoleIds)
      ? existing.levels!.ignoredRoleIds
      : [],
    roleRewards: Array.isArray(existing.levels?.roleRewards)
      ? existing.levels!.roleRewards
      : [],
  };
  const enabledCommands = Array.isArray(existing.enabledCommands)
    ? existing.enabledCommands.filter((c) => c !== 'ticket')
    : base.enabledCommands;

  return {
    ...base,
    ...existing,
    guildId,
    enabledCommands,
    welcomeCard: {
      ...createDefaultWelcomeCardLayout(),
      ...(existing.welcomeCard || {}),
    },
    autoRole: {
      ...createDefaultAutoRoleSettings(),
      ...(existing.autoRole || {}),
    },
    tempVoice: {
      ...createDefaultTempVoiceSettings(),
      ...(existing.tempVoice || {}),
    },
    colors: {
      ...createDefaultColorsSettings(),
      ...(existing.colors || {}),
    },
    membership: {
      ...createDefaultMembershipSettings(),
      ...(existing.membership || {}),
      packages: Array.isArray(existing.membership?.packages)
        ? existing.membership!.packages
        : createDefaultMembershipSettings().packages,
    },
    levels: rawLevels,
    credits: rawCredits,
    say: {
      ...createDefaultSaySettings(),
      ...(existing.say || {}),
    },
    rulesPanel: {
      ...createDefaultRulesPanelSettings(),
      ...(existing.rulesPanel || {}),
      items: Array.isArray(existing.rulesPanel?.items)
        ? existing.rulesPanel!.items
        : createDefaultRulesPanelSettings().items,
    },
  };
}

function getOrCreateGuildConfig(guildId: string, guildName = 'Discord Server'): GuildConfig {
  const existing = guildConfigs.get(guildId);
  if (existing) {
    return mergeGuildConfigWithDefaults(guildId, guildName, existing);
  }
  const created = createDefaultGuildConfig(guildId, guildName, 'bot');
  guildConfigs.set(guildId, created);
  persistConfigs();
  return created;
}

function getSecretCipherKey(): Buffer {
  return crypto.createHash('sha256').update(SESSION_SECRET).digest();
}

function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getSecretCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(encoded: string | undefined): string {
  if (!encoded || typeof encoded !== 'string') return '';
  const parts = encoded.split(':');
  if (parts.length !== 3) return '';
  try {
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const ciphertext = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getSecretCipherKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

function maskTokenPreview(token: string | undefined, last4?: string): string {
  if (token && token.length >= 6) {
    return `••••••••${token.slice(-6)}`;
  }
  if (last4) {
    return `••••••••${last4}`;
  }
  return '';
}

function normalizeBotPresence(raw?: Partial<BotPresenceConfig> | null): BotPresenceConfig {
  const allowedStatuses: BotPresenceStatus[] = ['online', 'idle', 'dnd', 'invisible'];
  const allowedActivities: BotActivityType[] = [
    'none',
    'custom',
    'playing',
    'streaming',
    'listening',
    'watching',
    'competing',
  ];
  const status = raw?.status && allowedStatuses.includes(raw.status) ? raw.status : 'online';
  const activityType = raw?.activityType && allowedActivities.includes(raw.activityType) ? raw.activityType : 'custom';
  const storyText = typeof raw?.storyText === 'string' ? raw.storyText.slice(0, 128) : '';
  const streamUrl = typeof raw?.streamUrl === 'string' ? raw.streamUrl.trim().slice(0, 200) : '';
  return { status, activityType, storyText, streamUrl };
}

function loadPersistedSessions(): void {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')) as Record<string, StoredDiscordAuth>;
      const cutoff = Date.now() - 8 * 24 * 3600 * 1000;
      for (const [sid, data] of Object.entries(raw)) {
        if (!data || !data.user?.id) continue;
        if (data.updatedAt && Date.parse(data.updatedAt) < cutoff) continue;
        const owner = isSiteOwnerUser(data.user);
        data.user.isSiteOwner = owner;
        data.user.roleName = owner ? 'Site Owner' : 'Administrator';
        sessionStore.set(sid, data);
      }
    }
  } catch {
    // start clean on parse failure
  }
}

function persistSessions(): void {
  try {
    const obj: Record<string, StoredDiscordAuth> = {};
    for (const [k, v] of sessionStore.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${SESSIONS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, SESSIONS_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedMainBotSettings(): void {
  try {
    if (fs.existsSync(MAIN_BOT_SETTINGS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(MAIN_BOT_SETTINGS_FILE, 'utf8')) as MainBotSettingsRecord;
      mainBotSettings = {
        ...raw,
        presence: normalizeBotPresence(raw.presence),
      };
    }
  } catch {
    mainBotSettings = { presence: createDefaultBotPresence() };
  }
}

function persistMainBotSettings(): void {
  try {
    const tmpFile = `${MAIN_BOT_SETTINGS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(mainBotSettings, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, MAIN_BOT_SETTINGS_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedCustomBots(): void {
  try {
    if (fs.existsSync(CUSTOM_BOTS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CUSTOM_BOTS_FILE, 'utf8')) as Record<string, HostedBotRecord>;
      for (const [id, rec] of Object.entries(raw)) {
        if (!rec || !rec.id) continue;
        customBotRecords.set(id, {
          ...rec,
          guildIds: Array.isArray(rec.guildIds) ? rec.guildIds : [],
          presence: normalizeBotPresence(rec.presence),
        });
      }
    }
  } catch {
    // start clean
  }
}

function persistCustomBots(): void {
  try {
    const obj: Record<string, HostedBotRecord> = {};
    for (const [k, v] of customBotRecords.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${CUSTOM_BOTS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, CUSTOM_BOTS_FILE);
  } catch {
    // non-fatal
  }
}

function loadPersistedPlatformSettings(): void {
  try {
    if (fs.existsSync(PLATFORM_SETTINGS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(PLATFORM_SETTINGS_FILE, 'utf8')) as Partial<PlatformSettings>;
      platformSettings = {
        customBotAccess: raw.customBotAccess === 'all' ? 'all' : 'pro_only',
      };
    }
  } catch {
    platformSettings = { customBotAccess: 'pro_only' };
  }
}

function persistPlatformSettings(): void {
  try {
    const tmpFile = `${PLATFORM_SETTINGS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(platformSettings, null, 2), 'utf8');
    fs.renameSync(tmpFile, PLATFORM_SETTINGS_FILE);
  } catch {
    // non-fatal
  }
}

loadPersistedConfigs();
loadPersistedTickets();
loadPersistedMemberRoles();
loadPersistedTempVoices();
loadPersistedMembershipOrders();
loadPersistedProLicenses();
loadPersistedSessions();
loadPersistedMainBotSettings();
loadPersistedCustomBots();
loadPersistedPlatformSettings();
loadPersistedMemberEconomy();
loadPersistedCreditTransactions();
loadPersistedBanEvasion();

interface SessionTokenPayload {
  sid: string;
  exp: number;
}

function signSessionToken(sid: string): string {
  const payload: SessionTokenPayload = { sid, exp: Date.now() + 7 * 24 * 3600 * 1000 };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySessionToken(token: string | undefined): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed.sid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function signOAuthState(origin: string, nonce?: string): string {
  const data = Buffer.from(
    JSON.stringify({ origin, nonce: nonce || crypto.randomBytes(8).toString('hex') }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyOAuthState(state: string | undefined): { origin: string; nonce?: string } | null {
  if (!state) return null;
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as { origin: string; nonce?: string };
    return isAllowedOrigin(parsed.origin) ? parsed : null;
  } catch {
    return null;
  }
}

function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

function cleanupExpiredPendingOAuth(): void {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [k, v] of pendingOAuthFlows.entries()) {
    if (v.createdAt < cutoff) pendingOAuthFlows.delete(k);
  }
}

function setSessionCookie(req: Request, res: Response, sessionToken: string, baseUrl?: string): void {
  const isSecure = Boolean(
    req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      (baseUrl && baseUrl.startsWith('https://'))
  );
  res.cookie('zyro_session', sessionToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    ...(isSecure ? { partitioned: true } : {}),
    path: '/',
    maxAge: 7 * 24 * 3600 * 1000,
  });
}

interface AuthedRequest extends Request {
  authData?: StoredDiscordAuth;
  sessionId?: string;
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query.token === 'string' && req.query.token.length > 0) {
    return req.query.token;
  }
  if (req.cookies && typeof req.cookies.zyro_session === 'string') {
    return req.cookies.zyro_session;
  }
  return undefined;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  const parsed = verifySessionToken(token);
  if (!parsed) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const stored = sessionStore.get(parsed.sid);
  if (!stored) {
    res.status(401).json({ error: 'Session expired. Please sign in with Discord again.' });
    return;
  }
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!hasBearer && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const requestedWith = req.headers['x-requested-with'];
    let originValid = false;
    if (origin && host) {
      try {
        originValid = new URL(origin).host === String(host);
      } catch {
        originValid = false;
      }
    }
    if (!originValid && requestedWith !== 'XMLHttpRequest') {
      res.status(403).json({ error: 'Cross-origin verification failed.' });
      return;
    }
  }
  req.authData = stored;
  req.sessionId = parsed.sid;
  next();
}

function userHasAdminAccessToGuild(authData: StoredDiscordAuth | undefined, guildId: string): boolean {
  if (!authData || !guildId) return false;
  if (isSiteOwnerUser(authData.user)) return true;
  return authData.adminGuildIds.includes(guildId);
}

function requireGuildAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const guildId = req.params.guildId;
  if (!userHasAdminAccessToGuild(req.authData, guildId)) {
    res.status(403).json({ error: 'Administrator permission required for this server.' });
    return;
  }
  next();
}

function requireSiteOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!isSiteOwnerUser(req.authData?.user)) {
    res.status(403).json({ error: 'هذا القسم حصري لمالك الموقع.' });
    return;
  }
  next();
}

function isAllowedDiscordWebhook(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (host !== 'discord.com' && host !== 'discordapp.com') return false;
    return u.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

async function dispatchWebhookAlert(
  webhookUrl: string | undefined,
  title: string,
  details: string,
  severity: LogSeverity
): Promise<void> {
  if (!webhookUrl || !isAllowedDiscordWebhook(webhookUrl)) return;
  const color = severity === 'critical' ? 0xdc2626 : severity === 'warning' ? 0xd97706 : 0x7c3aed;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Zyro Alerts',
        embeds: [
          {
            title: title.slice(0, 120),
            description: details.slice(0, 500),
            color,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
  } catch {
    // non-blocking
  }
}

interface RealtimeEvent {
  id: string;
  guildId: string;
  eventType: string;
  actor: string;
  target?: string;
  details: string;
  severity: LogSeverity;
  channel?: string;
  createdAt: string;
}

function broadcastEvent(evt: RealtimeEvent): void {
  const line = `data: ${JSON.stringify(evt)}\n\n`;
  for (const client of sseClients) {
    if (client.guildId && client.guildId !== evt.guildId) continue;
    try {
      client.res.write(line);
    } catch {
      sseClients.delete(client);
    }
  }
}

function evaluateProtection(
  cfg: GuildConfig,
  content: string,
  authorTag: string
): { blocked: boolean; reason?: string; action?: string } {
  const text = content.trim();
  const mentionMatches = text.match(/<@!?\d+>|@everyone|@here/g) || [];
  if (mentionMatches.length > (cfg.maxMentions || 5)) {
    return {
      blocked: true,
      reason: `تجاوز حد المنشن المسموح (${mentionMatches.length}/${cfg.maxMentions})`,
      action: cfg.punishmentMode,
    };
  }
  if (cfg.antiLinksEnabled) {
    const hasLink = /(https?:\/\/[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+)/i.test(text);
    if (hasLink) {
      return {
        blocked: true,
        reason: `إرسال رابط خارجي بواسطة ${authorTag}`,
        action: cfg.punishmentMode,
      };
    }
  }
  for (const word of cfg.blockedWords || []) {
    if (word && text.toLowerCase().includes(word.toLowerCase())) {
      return { blocked: true, reason: `كلمة محظورة (${word})`, action: cfg.punishmentMode };
    }
  }
  if (cfg.antiSpamEnabled) {
    const now = Date.now();
    const list = (recentMessages.get(authorTag) || []).filter((ts) => now - ts < 6000);
    list.push(now);
    recentMessages.set(authorTag, list);
    if (list.length >= 5) {
      return { blocked: true, reason: 'تكرار رسائل سريع (Anti-Spam)', action: cfg.punishmentMode };
    }
  }
  return { blocked: false };
}

function resolveLocalBannerPath(bannerUrl: string): string | null {
  if (!bannerUrl || !bannerUrl.startsWith('/uploads/banners/')) return null;
  const filename = path.basename(bannerUrl);
  if (!/^[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif)$/.test(filename)) return null;
  const resolved = path.resolve(BANNERS_DIR, filename);
  if (!resolved.startsWith(BANNERS_DIR + path.sep)) return null;
  return fs.existsSync(resolved) ? resolved : null;
}

async function prepareAutoLineAttachment(
  localPath: string,
  rawWidth?: number,
  rawHeight?: number
): Promise<AttachmentBuilder> {
  const targetW = Math.min(1600, Math.max(0, Number(rawWidth) || 0));
  const targetH = Math.min(1000, Math.max(0, Number(rawHeight) || 0));
  const ext = path.extname(localPath).toLowerCase();

  if ((targetW === 0 && targetH === 0) || ext === '.gif') {
    return new AttachmentBuilder(localPath, { name: path.basename(localPath) });
  }

  try {
    const img = await loadImage(localPath);
    let w = img.width;
    let h = img.height;
    if (targetW > 0 && targetH > 0) {
      w = Math.min(1600, Math.max(16, targetW));
      h = Math.min(1000, Math.max(2, targetH));
    } else if (targetH > 0) {
      h = Math.min(1000, Math.max(2, targetH));
      w = Math.min(1600, Math.max(16, Math.round(img.width * (h / img.height))));
    } else if (targetW > 0) {
      w = Math.min(1600, Math.max(16, targetW));
      h = Math.min(1000, Math.max(2, Math.round(img.height * (w / img.width))));
    }
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return new AttachmentBuilder(canvas.toBuffer('image/png'), { name: 'line.png' });
  } catch {
    return new AttachmentBuilder(localPath, { name: path.basename(localPath) });
  }
}

function getActiveMainBotToken(): string {
  const override = decryptSecret(mainBotSettings.encryptedToken);
  if (override) return override.trim();
  return process.env.DISCORD_BOT_TOKEN?.trim() || '';
}

function isGuildHandledByCustomBot(guildId: string): boolean {
  for (const [id, client] of customBotClients.entries()) {
    const rec = customBotRecords.get(id);
    if (rec?.enabled && client.isReady() && client.guilds.cache.has(guildId)) {
      return true;
    }
  }
  return false;
}

function resolveGuildBotClient(guildId: string): Client | null {
  for (const [id, client] of customBotClients.entries()) {
    const rec = customBotRecords.get(id);
    if (rec?.enabled && client.isReady() && client.guilds.cache.has(guildId)) {
      return client;
    }
  }
  if (discordClient && discordClient.isReady()) {
    return discordClient;
  }
  return null;
}

function resolveGuildBotToken(guildId: string): string {
  for (const [id, client] of customBotClients.entries()) {
    const rec = customBotRecords.get(id);
    if (rec?.enabled && client.isReady() && client.guilds.cache.has(guildId)) {
      const tok = decryptSecret(rec.encryptedToken);
      if (tok) return tok;
    }
  }
  return getActiveMainBotToken();
}

async function fetchBotGuildIds(): Promise<
  Map<string, { name?: string; iconUrl?: string | null; memberCount?: number; handledBy: 'main' | 'custom'; botTag?: string }>
> {
  const map = new Map<
    string,
    { name?: string; iconUrl?: string | null; memberCount?: number; handledBy: 'main' | 'custom'; botTag?: string }
  >();

  if (discordClient && discordClient.isReady()) {
    for (const [id, g] of discordClient.guilds.cache.entries()) {
      map.set(id, {
        name: g.name,
        iconUrl: g.iconURL({ extension: 'png', size: 128 }),
        memberCount: g.memberCount,
        handledBy: 'main',
        botTag: discordClient.user?.tag,
      });
    }
  } else {
    const token = getActiveMainBotToken();
    if (token) {
      try {
        const res = await fetch('https://discord.com/api/v10/users/@me/guilds?with_counts=true', {
          headers: { Authorization: `Bot ${token}` },
        });
        if (res.ok) {
          const list = (await res.json()) as Array<{
            id: string;
            name?: string;
            icon?: string | null;
            approximate_member_count?: number;
          }>;
          for (const g of list) {
            map.set(g.id, {
              name: g.name,
              iconUrl: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : null,
              memberCount: g.approximate_member_count,
              handledBy: 'main',
            });
          }
        }
      } catch {
        // ignore
      }
    }
  }

  for (const [id, client] of customBotClients.entries()) {
    const rec = customBotRecords.get(id);
    if (!rec?.enabled || !client.isReady()) continue;
    for (const [gid, g] of client.guilds.cache.entries()) {
      map.set(gid, {
        name: g.name,
        iconUrl: g.iconURL({ extension: 'png', size: 128 }),
        memberCount: g.memberCount,
        handledBy: 'custom',
        botTag: client.user?.tag || rec.botTag,
      });
    }
  }

  return map;
}

async function fetchGuildResourcesFromDiscord(
  guildId: string,
  preferCache = false
): Promise<{
  textChannels: DiscordChannelItem[];
  voiceChannels: DiscordChannelItem[];
  categories: DiscordChannelItem[];
  roles: DiscordRoleItem[];
  emojis: DiscordEmojiItem[];
  memberCount: number;
}> {
  const botClient = resolveGuildBotClient(guildId);
  const cachedGuild = botClient?.isReady() ? botClient.guilds.cache.get(guildId) : undefined;
  if (preferCache && cachedGuild && (cachedGuild.channels.cache.size > 0 || cachedGuild.roles.cache.size > 0)) {
    const allChannels = Array.from(cachedGuild.channels.cache.values()).sort(
      (a, b) => ((a as { rawPosition?: number }).rawPosition ?? 0) - ((b as { rawPosition?: number }).rawPosition ?? 0)
    );
    return {
      textChannels: allChannels
        .filter((c) => c.type === 0 || c.type === 5)
        .map((c) => ({ id: c.id, name: c.name, type: c.type, parentId: c.parentId })),
      voiceChannels: allChannels
        .filter((c) => c.type === 2 || c.type === 13)
        .map((c) => ({ id: c.id, name: c.name, type: c.type, parentId: c.parentId })),
      categories: allChannels
        .filter((c) => c.type === 4)
        .map((c) => ({ id: c.id, name: c.name, type: c.type })),
      roles: Array.from(cachedGuild.roles.cache.values())
        .filter((r) => r.name !== '@everyone')
        .sort((a, b) => b.position - a.position)
        .map((r) => ({
          id: r.id,
          name: r.name,
          color: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : '#94A3B8',
          position: r.position,
          managed: Boolean(r.managed),
        })),
      emojis: Array.from(cachedGuild.emojis.cache.values())
        .filter((e) => Boolean(e.name))
        .map((e) => ({
          id: e.id,
          name: e.name || 'emoji',
          animated: Boolean(e.animated),
          url: e.imageURL({ extension: e.animated ? 'gif' : 'png', size: 64 }),
          tag: e.animated ? `<a:${e.name}:${e.id}>` : `<:${e.name}:${e.id}>`,
        })),
      memberCount: cachedGuild.memberCount || 0,
    };
  }

  const token = resolveGuildBotToken(guildId);
  if (!token) {
    return { textChannels: [], voiceChannels: [], categories: [], roles: [], emojis: [], memberCount: 0 };
  }

  const timeoutSignal = AbortSignal.timeout(4500);
  const [chRes, roleRes, guildRes, emojiRes] = await Promise.all([
    fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, {
      headers: { Authorization: `Bot ${token}` },
      signal: timeoutSignal,
    }).catch(() => null),
    fetch(`https://discord.com/api/v10/guilds/${guildId}/roles`, {
      headers: { Authorization: `Bot ${token}` },
      signal: timeoutSignal,
    }).catch(() => null),
    fetch(`https://discord.com/api/v10/guilds/${guildId}?with_counts=true`, {
      headers: { Authorization: `Bot ${token}` },
      signal: timeoutSignal,
    }).catch(() => null),
    fetch(`https://discord.com/api/v10/guilds/${guildId}/emojis`, {
      headers: { Authorization: `Bot ${token}` },
      signal: timeoutSignal,
    }).catch(() => null),
  ]);

  const rawChannels = chRes?.ok
    ? ((await chRes.json()) as Array<{ id: string; name: string; type: number; parent_id?: string | null; position?: number }>)
    : [];
  const rawRoles = roleRes?.ok
    ? ((await roleRes.json()) as Array<{ id: string; name: string; color: number; position: number; managed: boolean }>)
    : [];
  const guildData = guildRes?.ok
    ? ((await guildRes.json()) as { approximate_member_count?: number })
    : {};
  const rawEmojis = emojiRes?.ok
    ? ((await emojiRes.json()) as Array<{ id: string; name?: string | null; animated?: boolean }>)
    : [];

  const sortedChannels = [...rawChannels].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const textChannels: DiscordChannelItem[] = sortedChannels
    .filter((c) => c.type === 0 || c.type === 5)
    .map((c) => ({ id: c.id, name: c.name, type: c.type, parentId: c.parent_id }));

  const voiceChannels: DiscordChannelItem[] = sortedChannels
    .filter((c) => c.type === 2 || c.type === 13)
    .map((c) => ({ id: c.id, name: c.name, type: c.type, parentId: c.parent_id }));

  const categories: DiscordChannelItem[] = sortedChannels
    .filter((c) => c.type === 4)
    .map((c) => ({ id: c.id, name: c.name, type: c.type }));

  const roles: DiscordRoleItem[] = rawRoles
    .filter((r) => r.name !== '@everyone')
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : '#94A3B8',
      position: r.position,
      managed: Boolean(r.managed),
    }));

  const emojis: DiscordEmojiItem[] = rawEmojis
    .filter((e) => Boolean(e.id && e.name))
    .map((e) => {
      const animated = Boolean(e.animated);
      const name = String(e.name || 'emoji');
      return {
        id: e.id,
        name,
        animated,
        url: `https://cdn.discordapp.com/emojis/${e.id}.${animated ? 'gif' : 'png'}?size=64`,
        tag: animated ? `<a:${name}:${e.id}>` : `<:${name}:${e.id}>`,
      };
    });

  const memberCount = cachedGuild?.memberCount || guildData.approximate_member_count || 0;

  return { textChannels, voiceChannels, categories, roles, emojis, memberCount };
}

function isValidSlashName(name: string): boolean {
  return /^[\p{Ll}\p{Lo}\p{N}_-]{1,32}$/u.test(name);
}

function normalizeSlashName(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{Ll}\p{Lo}\p{N}_-]/gu, '')
    .slice(0, 32);
  return isValidSlashName(cleaned) ? cleaned : null;
}

async function syncGuildSlashCommands(guildId: string, explicitClient?: Client): Promise<void> {
  const botClient = explicitClient || resolveGuildBotClient(guildId);
  if (!botClient || !botClient.isReady()) return;
  try {
    const guild = await botClient.guilds.fetch(guildId);
    const cfg = getOrCreateGuildConfig(guildId, guild.name);
    const builders: SlashCommandBuilder[] = [];
    const seen = new Set<string>();

    const pushBuilder = (rawName: string, desc: string, configure?: (b: SlashCommandBuilder) => void) => {
      const slug = normalizeSlashName(rawName);
      if (!slug || seen.has(slug)) return;
      seen.add(slug);
      const b = new SlashCommandBuilder().setName(slug).setDescription(desc.slice(0, 100) || 'Zyro command');
      configure?.(b);
      builders.push(b);
    };

    const sysDescriptions: Record<string, string> = {
      ban: 'حظر عضو من السيرفر',
      kick: 'طرد عضو من السيرفر',
      mute: 'إسكات عضو مؤقتاً',
      clear: 'مسح عدد من الرسائل في الروم',
      lock: 'قفل الروم الحالي',
      unlock: 'فتح الروم الحالي',
      role: 'إعطاء أو إزالة رتبة لعضو',
      userinfo: 'عرض معلومات العضو',
      serverinfo: 'عرض معلومات السيرفر',
    };

    for (const cmdName of cfg.enabledCommands || []) {
      if (cmdName === 'ticket') continue;
      const ov = cfg.commandOverrides?.[cmdName];
      const triggerName = ov?.customName?.trim() ? ov.customName.trim() : cmdName;
      const desc = sysDescriptions[cmdName] || `أمر ${triggerName}`;

      pushBuilder(triggerName, desc, (b) => {
        if (['ban', 'kick', 'mute'].includes(cmdName)) {
          b.addUserOption((o) => o.setName('member').setDescription('العضو المستهدف').setRequired(true));
          if (cmdName === 'mute') {
            b.addIntegerOption((o) => o.setName('minutes').setDescription('المدة بالدقائق').setRequired(false));
          }
          b.addStringOption((o) => o.setName('reason').setDescription('السبب').setRequired(false));
        } else if (cmdName === 'clear') {
          b.addIntegerOption((o) => o.setName('amount').setDescription('عدد الرسائل').setRequired(false));
        } else if (cmdName === 'role') {
          b.addUserOption((o) => o.setName('member').setDescription('العضو').setRequired(true));
          b.addRoleOption((o) => o.setName('role').setDescription('الرتبة').setRequired(true));
        } else if (cmdName === 'userinfo') {
          b.addUserOption((o) => o.setName('member').setDescription('العضو').setRequired(false));
        }
      });
    }

    for (const custom of cfg.customCommands || []) {
      if (!custom.enabled || builders.length >= 90) continue;
      pushBuilder(custom.name, custom.description || `أمر ${custom.name}`, (b) => {
        if (
          [
            'give_role',
            'remove_role',
            'toggle_role',
            'timeout_member',
            'kick_member',
            'ban_member',
            'dm_user',
            'create_role',
            'create_channel',
            'create_role_and_channel',
          ].includes(custom.actionType)
        ) {
          b.addUserOption((o) => o.setName('member').setDescription('العضو المستهدف').setRequired(false));
        }
        if (
          ['create_role', 'create_channel', 'create_role_and_channel'].includes(custom.actionType) &&
          custom.nameInputMode !== 'none'
        ) {
          b.addStringOption((o) =>
            o
              .setName('name')
              .setDescription(custom.namePromptText || 'الاسم المطلوب')
              .setRequired(custom.nameInputMode === 'required')
          );
        }
        if (['ai_reply', 'dm_user', 'announce_channel'].includes(custom.actionType)) {
          b.addStringOption((o) => o.setName('input').setDescription('النص أو السؤال').setRequired(false));
        }
      });
    }

    if (cfg.levels?.enabled || cfg.credits?.enabled) {
      pushBuilder('balance', 'عرض بطاقة الرصيد والمستوى الخاصة بك أو بعضو آخر', (b) => {
        b.addUserOption((o) => o.setName('member').setDescription('العضو المستهدف (اختياري)').setRequired(false));
      });
      pushBuilder('leaderboard', 'عرض أعلى الأعضاء في المستوى والرصيد في السيرفر', (b) => {
        b.addStringOption((o) =>
          o
            .setName('type')
            .setDescription('نوع الترتيب')
            .setRequired(false)
            .addChoices(
              { name: 'المستويات (Levels)', value: 'levels' },
              { name: 'الأرصدة (Credits)', value: 'credits' }
            )
        );
      });
      if (cfg.credits?.enabled) {
        if (cfg.credits.transferEnabled) {
          pushBuilder('transfer', 'تحويل رصيد إلى عضو آخر في السيرفر', (b) => {
            b.addUserOption((o) => o.setName('member').setDescription('العضو المستلم').setRequired(true));
            b.addIntegerOption((o) => o.setName('amount').setDescription('المبلغ المراد تحويله').setRequired(true).setMinValue(1));
          });
        }
        pushBuilder('credits-add', 'إضافة رصيد لعضو (للإدارة في الديسكورد)', (b) => {
          b.addUserOption((o) => o.setName('member').setDescription('العضو المستلم').setRequired(true));
          b.addIntegerOption((o) => o.setName('amount').setDescription('المبلغ').setRequired(true).setMinValue(1));
          b.addStringOption((o) => o.setName('reason').setDescription('السبب (اختياري)').setRequired(false));
        });
        pushBuilder('credits-remove', 'خصم رصيد من عضو (للإدارة في الديسكورد)', (b) => {
          b.addUserOption((o) => o.setName('member').setDescription('العضو المستهدف').setRequired(true));
          b.addIntegerOption((o) => o.setName('amount').setDescription('المبلغ المخصوم').setRequired(true).setMinValue(1));
          b.addStringOption((o) => o.setName('reason').setDescription('السبب (اختياري)').setRequired(false));
        });
        pushBuilder('credits-reset', 'تصفير رصيد عضو محدد (للإدارة في الديسكورد)', (b) => {
          b.addUserOption((o) => o.setName('member').setDescription('العضو المستهدف').setRequired(true));
          b.addStringOption((o) => o.setName('reason').setDescription('السبب (اختياري)').setRequired(false));
        });
        pushBuilder('credits-reset-all', 'تصفير أرصدة جميع أعضاء السيرفر (للإدارة في الديسكورد)', (b) => {
          b.addStringOption((o) => o.setName('confirm').setDescription('اكتب تأكيد لإتمام التصفير الشامل').setRequired(true));
          b.addStringOption((o) => o.setName('reason').setDescription('السبب (اختياري)').setRequired(false));
        });
      }
    }

    await guild.commands.set(builders.map((b) => b.toJSON()));
  } catch (err) {
    console.warn('Slash command sync skipped:', err instanceof Error ? err.message : err);
  }
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function hasCommandAccess(
  member: GuildMember | null,
  allowedRoleIds: string[] | undefined,
  requiredPerm: CommandRequiredPermission
): boolean {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;

  if (allowedRoleIds && allowedRoleIds.length > 0) {
    const hasAllowedRole = allowedRoleIds.some((rid) => member.roles.cache.has(rid));
    if (!hasAllowedRole) return false;
  }

  switch (requiredPerm) {
    case 'administrator':
      return member.permissions.has(PermissionFlagsBits.Administrator);
    case 'ban_members':
      return member.permissions.has(PermissionFlagsBits.BanMembers);
    case 'kick_members':
      return member.permissions.has(PermissionFlagsBits.KickMembers);
    case 'moderate_members':
      return member.permissions.has(PermissionFlagsBits.ModerateMembers);
    case 'manage_messages':
      return member.permissions.has(PermissionFlagsBits.ManageMessages);
    case 'manage_roles':
      return member.permissions.has(PermissionFlagsBits.ManageRoles);
    case 'manage_channels':
      return member.permissions.has(PermissionFlagsBits.ManageChannels);
    default:
      return true;
  }
}

function renderTemplate(
  template: string,
  ctx: {
    userMention: string;
    username: string;
    targetMention?: string;
    serverName: string;
    memberCount: number;
    channelName: string;
    argsText: string;
    reason?: string;
    createdRoleMention?: string;
    createdChannelMention?: string;
    targetName?: string;
  }
): string {
  return template
    .replace(/\{user\}/g, ctx.userMention)
    .replace(/\{mention\}/g, ctx.targetMention || ctx.userMention)
    .replace(/\{target\}/g, ctx.targetMention || ctx.userMention)
    .replace(/\{username\}/g, ctx.username)
    .replace(/\{server\}/g, ctx.serverName)
    .replace(/\{count\}/g, String(ctx.memberCount))
    .replace(/\{members\}/g, String(ctx.memberCount))
    .replace(/\{channel\}/g, ctx.channelName)
    .replace(/\{args\}/g, ctx.argsText)
    .replace(/\{reason\}/g, ctx.reason || 'بدون سبب')
    .replace(/\{created_role\}/g, ctx.createdRoleMention || '')
    .replace(/\{created_channel\}/g, ctx.createdChannelMention || '')
    .replace(/\{target_name\}/g, ctx.targetName || '');
}

async function renderWelcomeCardBuffer(
  rawLayout: WelcomeCardLayout | undefined,
  opts: {
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    serverName: string;
    memberCount: number;
  }
): Promise<Buffer> {
  const layout: WelcomeCardLayout = { ...createDefaultWelcomeCardLayout(), ...(rawLayout || {}) };
  const bgPath = resolveLocalBannerPath(layout.backgroundUrl);
  let width = layout.canvasWidth || 900;
  let height = layout.canvasHeight || 360;
  let bgImg: Awaited<ReturnType<typeof loadImage>> | null = null;

  if (bgPath) {
    try {
      bgImg = await loadImage(bgPath);
      width = Math.min(1280, Math.max(320, bgImg.width));
      height = Math.max(180, Math.round(bgImg.height * (width / bgImg.width)));
    } catch {
      bgImg = null;
    }
  }

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, width, height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#130D24');
    grad.addColorStop(0.55, '#1E1138');
    grad.addColorStop(1, '#090711');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Avatar rendering
  const avatarDiam = Math.max(36, Math.round(height * (Math.min(85, Math.max(10, layout.avatarSize || 34)) / 100)));
  const avatarCx = Math.round(width * ((layout.avatarX ?? 50) / 100));
  const avatarCy = Math.round(height * ((layout.avatarY ?? 40) / 100));
  const ax = avatarCx - avatarDiam / 2;
  const ay = avatarCy - avatarDiam / 2;
  const borderWidth = Math.min(20, Math.max(0, Number(layout.avatarBorderWidth ?? 4)));
  const radius = layout.avatarShape === 'rounded' ? Math.round(avatarDiam * 0.18) : avatarDiam / 2;

  let avatarImg: Awaited<ReturnType<typeof loadImage>> | null = null;
  if (opts.avatarUrl && isSafeHttpUrl(opts.avatarUrl)) {
    try {
      const avRes = await fetch(opts.avatarUrl);
      if (avRes.ok) {
        const avBuf = Buffer.from(await avRes.arrayBuffer());
        avatarImg = await loadImage(avBuf);
      }
    } catch {
      avatarImg = null;
    }
  }

  const drawRoundedRectPath = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    if (layout.avatarShape !== 'rounded') {
      ctx.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
    }
    ctx.closePath();
  };

  ctx.save();
  drawRoundedRectPath(ax, ay, avatarDiam, avatarDiam, radius);
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, ax, ay, avatarDiam, avatarDiam);
  } else {
    ctx.fillStyle = '#7C3AED';
    ctx.fillRect(ax, ay, avatarDiam, avatarDiam);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.round(avatarDiam * 0.44)}px "Noto Sans Arabic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((opts.displayName || 'Z').slice(0, 1).toUpperCase(), avatarCx, avatarCy);
  }
  ctx.restore();

  if (borderWidth > 0) {
    ctx.save();
    drawRoundedRectPath(ax, ay, avatarDiam, avatarDiam, radius);
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = layout.avatarBorderColor || '#A855F7';
    ctx.stroke();
    ctx.restore();
  }

  const scale = width / 900;

  if (layout.showUsername !== false) {
    const fontSize = Math.max(12, Math.round((layout.usernameSize || 34) * scale));
    const ux = Math.round(width * ((layout.usernameX ?? 50) / 100));
    const uy = Math.round(height * ((layout.usernameY ?? 72) / 100));
    ctx.save();
    ctx.font = `bold ${fontSize}px "Noto Sans Arabic", "Noto Naskh Arabic", "Noto Sans Display", sans-serif`;
    ctx.textAlign = layout.usernameAlign || 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = Math.max(4, Math.round(8 * scale));
    ctx.fillStyle = layout.usernameColor || '#FFFFFF';
    ctx.fillText(opts.displayName.slice(0, 42), ux, uy);
    ctx.restore();
  }

  if (layout.showText !== false && layout.customText?.trim()) {
    const renderedText = layout.customText
      .replace(/\{user\}/g, `@${opts.username}`)
      .replace(/\{username\}/g, opts.displayName)
      .replace(/\{server\}/g, opts.serverName)
      .replace(/\{count\}/g, String(opts.memberCount));
    const fontSize = Math.max(10, Math.round((layout.textSize || 22) * scale));
    const tx = Math.round(width * ((layout.textX ?? 50) / 100));
    const ty = Math.round(height * ((layout.textY ?? 85) / 100));
    ctx.save();
    ctx.font = `600 ${fontSize}px "Noto Sans Arabic", "Noto Naskh Arabic", "Noto Sans Display", sans-serif`;
    ctx.textAlign = layout.textAlign || 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = Math.max(3, Math.round(6 * scale));
    ctx.fillStyle = layout.textColor || '#E9D5FF';
    ctx.fillText(renderedText.slice(0, 90), tx, ty);
    ctx.restore();
  }

  return canvas.toBuffer('image/png');
}

const TICKET_EDIT_MENU_ITEMS: Array<{
  value: string;
  label: string;
  emojiName: string;
  file: string;
  fallbackEmoji: string;
}> = [
  { value: 'claim', label: 'استلام', emojiName: 'zyro_tk_claim', file: '11_take_ownership_e3b77efe.png', fallbackEmoji: '✋' },
  { value: 'transfer', label: 'تحويل الاستلام', emojiName: 'zyro_tk_transfer', file: '10_transfer_owner_a8e4bbfc.png', fallbackEmoji: '🔁' },
  { value: 'add', label: 'اضافة عضو', emojiName: 'zyro_tk_add', file: '07_allow_member_0eab6ea1.png', fallbackEmoji: '➕' },
  { value: 'remove', label: 'ازالة عضو', emojiName: 'zyro_tk_remove', file: '09_kick_voice_a853df81.png', fallbackEmoji: '➖' },
  { value: 'rename', label: 'تغيير الاسم', emojiName: 'zyro_tk_rename', file: '01_rename_08dd9a67.png', fallbackEmoji: '✏️' },
  { value: 'close', label: 'قفل التذكرة', emojiName: 'zyro_tk_close', file: '23_delete_room_742125c4.png', fallbackEmoji: '🔒' },
];

const ticketControlAppEmojisByBot = new Map<string, Map<string, { id: string; name: string }>>();
const ticketSectionAppEmojisByBot = new Map<string, Map<string, { id: string; name: string }>>();

async function resizeEmojiBufferIfNeeded(buf: Buffer): Promise<Buffer> {
  if (buf.length <= 240 * 1024) return buf;
  try {
    const img = await loadImage(buf);
    const canvas = createCanvas(128, 128);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    const ratio = Math.min(128 / img.width, 128 / img.height);
    const w = Math.round(img.width * ratio);
    const h = Math.round(img.height * ratio);
    ctx.drawImage(img, Math.round((128 - w) / 2), Math.round((128 - h) / 2), w, h);
    return canvas.toBuffer('image/png');
  } catch {
    return buf;
  }
}

async function ensureTicketControlAppEmojis(client: Client | null): Promise<void> {
  if (!client || !client.isReady()) return;
  const botKey = client.user?.id || 'main';
  let map = ticketControlAppEmojisByBot.get(botKey);
  if (!map) {
    map = new Map();
    ticketControlAppEmojisByBot.set(botKey, map);
  }
  if (map.size >= TICKET_EDIT_MENU_ITEMS.length) return;
  try {
    const app = await client.application?.fetch().catch(() => client.application);
    if (!app) return;
    const existing = await app.emojis.fetch().catch(() => null);
    const byName = new Map<string, { id: string; name: string }>();
    if (existing) {
      for (const em of existing.values()) {
        if (em.name) byName.set(em.name, { id: em.id, name: em.name });
      }
    }
    for (const item of TICKET_EDIT_MENU_ITEMS) {
      const found = byName.get(item.emojiName);
      if (found) {
        map.set(item.value, found);
        continue;
      }
      const iconPath = path.resolve(__dirname, 'public', 'assets', 'aistudio', item.file);
      if (!fs.existsSync(iconPath)) continue;
      try {
        const rawBuf = fs.readFileSync(iconPath);
        const buf = await resizeEmojiBufferIfNeeded(rawBuf);
        const created = await app.emojis.create({ attachment: buf, name: item.emojiName });
        if (created?.id) {
          map.set(item.value, { id: created.id, name: created.name || item.emojiName });
        }
      } catch {
        // fallback to unicode
      }
    }
  } catch {
    // non-fatal
  }
}

async function ensureTicketSectionAppEmoji(
  client: Client | null,
  iconUrl: string | undefined
): Promise<{ id: string; name: string } | null> {
  if (!client || !client.isReady() || !iconUrl?.trim()) return null;
  const localPath = resolveLocalBannerPath(iconUrl);
  if (!localPath) return null;

  const botKey = client.user?.id || 'main';
  let map = ticketSectionAppEmojisByBot.get(botKey);
  if (!map) {
    map = new Map();
    ticketSectionAppEmojisByBot.set(botKey, map);
  }

  const hash = crypto.createHash('md5').update(path.basename(localPath)).digest('hex').slice(0, 14);
  const emojiName = `zyro_tsec_${hash}`;
  const cached = map.get(emojiName);
  if (cached) return cached;

  try {
    const app = await client.application?.fetch().catch(() => client.application);
    if (!app) return null;
    const existing = await app.emojis.fetch().catch(() => null);
    if (existing) {
      for (const em of existing.values()) {
        if (em.name === emojiName) {
          const hit = { id: em.id, name: em.name };
          map.set(emojiName, hit);
          return hit;
        }
      }
    }
    const rawBuf = fs.readFileSync(localPath);
    const buf = await resizeEmojiBufferIfNeeded(rawBuf);
    const created = await app.emojis.create({ attachment: buf, name: emojiName });
    if (created?.id) {
      const createdEmoji = { id: created.id, name: created.name || emojiName };
      map.set(emojiName, createdEmoji);
      return createdEmoji;
    }
  } catch {
    return null;
  }
  return null;
}

function hasCreditsAdminAccess(member: GuildMember | null, cfg: GuildConfig): boolean {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const allowed = (cfg.credits?.adminRoleIds || []).filter(Boolean);
  return allowed.length > 0 && allowed.some((rid) => member.roles.cache.has(rid));
}

function captureGuildSnapshots(guild: Guild): void {
  try {
    const chMap = new Map<string, ChannelSnapshot>();
    for (const ch of guild.channels.cache.values()) {
      const overwrites = 'permissionOverwrites' in ch && ch.permissionOverwrites
        ? Array.from(ch.permissionOverwrites.cache.values()).map((ow) => ({
            id: ow.id,
            type: ow.type,
            allow: ow.allow.bitfield.toString(),
            deny: ow.deny.bitfield.toString(),
          }))
        : [];
      chMap.set(ch.id, {
        id: ch.id,
        name: ch.name,
        type: ch.type,
        parentId: ch.parentId ?? null,
        topic: 'topic' in ch ? (ch.topic as string | null) : null,
        nsfw: 'nsfw' in ch ? Boolean(ch.nsfw) : false,
        bitrate: 'bitrate' in ch ? Number(ch.bitrate) : undefined,
        userLimit: 'userLimit' in ch ? Number(ch.userLimit) : undefined,
        rateLimitPerUser: 'rateLimitPerUser' in ch ? Number(ch.rateLimitPerUser) : undefined,
        rawPosition: 'rawPosition' in ch ? Number(ch.rawPosition) : undefined,
        overwrites,
      });
    }
    guildChannelSnapshots.set(guild.id, chMap);

    const rMap = new Map<string, RoleSnapshot>();
    for (const r of guild.roles.cache.values()) {
      if (r.id === guild.id || r.managed) continue;
      rMap.set(r.id, {
        id: r.id,
        name: r.name,
        color: r.color,
        hoist: r.hoist,
        mentionable: r.mentionable,
        permissionsBitfield: r.permissions.bitfield.toString(),
        position: r.position,
      });
    }
    guildRoleSnapshots.set(guild.id, rMap);
  } catch {
    // non-fatal
  }
}

function recordBanEvasionFingerprint(guildId: string, user: User): void {
  const list = banEvasionRecords.get(guildId) || [];
  const filtered = list.filter((x) => x.userId !== user.id);
  filtered.unshift({
    userId: user.id,
    username: (user.username || '').toLowerCase(),
    globalName: (user.globalName || '').toLowerCase(),
    avatarHash: user.avatar || null,
    bannedAt: new Date().toISOString(),
  });
  banEvasionRecords.set(guildId, filtered.slice(0, 500));
  persistBanEvasion();
}

function levenshteinDist(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : Math.min(prev, dp[j], dp[j - 1]) + 1;
      prev = tmp;
    }
  }
  return dp[b.length];
}

function findBanEvasionMatch(guildId: string, user: User): BanEvasionRecord | null {
  const list = banEvasionRecords.get(guildId) || [];
  const cleanUser = (user.username || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
  const cleanGlobal = (user.globalName || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
  for (const rec of list) {
    if (rec.userId === user.id) return rec;
    if (rec.avatarHash && user.avatar && rec.avatarHash === user.avatar) return rec;
    const rUser = rec.username.replace(/[^a-z0-9\u0600-\u06ff]/g, '');
    if (cleanUser.length >= 4 && rUser.length >= 4) {
      if (cleanUser === rUser || levenshteinDist(cleanUser, rUser) <= 1) return rec;
    }
    const rGlobal = rec.globalName.replace(/[^a-z0-9\u0600-\u06ff]/g, '');
    if (cleanGlobal.length >= 4 && rGlobal.length >= 4 && cleanGlobal === rGlobal) {
      return rec;
    }
  }
  return null;
}

async function restoreChannelFromSnapshot(guild: Guild, snap: ChannelSnapshot): Promise<void> {
  try {
    let parentId = snap.parentId && guild.channels.cache.has(snap.parentId) ? snap.parentId : undefined;
    if (snap.type === ChannelType.GuildCategory) parentId = undefined;
    await guild.channels.create({
      name: snap.name,
      type: snap.type as never,
      parent: parentId,
      topic: snap.topic || undefined,
      nsfw: snap.nsfw,
      bitrate: snap.bitrate && snap.bitrate >= 8000 ? snap.bitrate : undefined,
      userLimit: snap.userLimit,
      rateLimitPerUser: snap.rateLimitPerUser,
      position: snap.rawPosition,
      permissionOverwrites: snap.overwrites.map((ow) => ({
        id: ow.id,
        type: ow.type,
        allow: BigInt(ow.allow || '0'),
        deny: BigInt(ow.deny || '0'),
      })),
      reason: 'Zyro Anti-Nuke Auto-Restore',
    });
  } catch {
    // non-fatal
  }
}

async function restoreRoleFromSnapshot(guild: Guild, snap: RoleSnapshot): Promise<void> {
  try {
    await guild.roles.create({
      name: snap.name,
      color: snap.color,
      hoist: snap.hoist,
      mentionable: snap.mentionable,
      permissions: BigInt(snap.permissionsBitfield || '0'),
      position: snap.position,
      reason: 'Zyro Anti-Nuke Auto-Restore',
    });
  } catch {
    // non-fatal
  }
}

async function handleAntiNukeEvent(opts: {
  guild: Guild;
  cfg: GuildConfig;
  auditType: AuditLogEvent;
  targetId: string;
  restoreFn?: () => Promise<void>;
  actionSummary: string;
}): Promise<void> {
  const { guild, cfg, auditType, targetId, restoreFn, actionSummary } = opts;
  if (!cfg.antiNukeEnabled) return;

  const meId = guild.members.me?.id || guild.client.user?.id;
  await new Promise((r) => setTimeout(r, 450));
  const auditLogs = await guild.fetchAuditLogs({ type: auditType, limit: 5 }).catch(() => null);
  const now = Date.now();
  const entry = auditLogs?.entries.find(
    (e) =>
      (!e.targetId || e.targetId === targetId) &&
      now - e.createdTimestamp < 12000
  );
  const executor = entry?.executor;
  if (!executor || executor.id === meId || executor.id === guild.ownerId) return;

  const execMember = await guild.members.fetch(executor.id).catch(() => null);
  const whitelist = cfg.antiNukeWhitelistIds || [];
  if (
    whitelist.includes(executor.id) ||
    execMember?.roles.cache.some((r) => whitelist.includes(r.id))
  ) {
    return;
  }

  const windowMs = Math.min(120, Math.max(3, Number(cfg.antiNukeWindowSeconds ?? 15) || 15)) * 1000;
  const threshold = Math.min(25, Math.max(1, Number(cfg.antiNukeThreshold ?? 3) || 3));
  const key = `${guild.id}:${executor.id}`;
  const recent = (nukeActionLog.get(key) || []).filter((ts) => now - ts <= windowMs);
  recent.push(now);
  nukeActionLog.set(key, recent);

  if (recent.length >= threshold) {
    nukeActionLog.delete(key);
    await guild.members
      .ban(executor.id, { reason: `Zyro Anti-Nuke: ${actionSummary}` })
      .catch(async () => {
        if (execMember?.kickable) {
          await execMember.kick(`Zyro Anti-Nuke: ${actionSummary}`).catch(() => undefined);
        }
      });

    if (restoreFn) {
      await restoreFn().catch(() => undefined);
    }

    const actorName = executor.username || executor.id;
    const details = `🚨 حظر فوري لـ ${actorName} (${actionSummary}) وتم استرجاع العنصر المحذوف تلقائياً!`;
    broadcastEvent({
      id: `evt_${Date.now()}`,
      guildId: guild.id,
      eventType: 'ANTI_NUKE_TRIGGERED',
      actor: actorName,
      target: targetId,
      details,
      severity: 'critical',
      createdAt: new Date().toISOString(),
    });
    if (cfg.logChannelId) {
      const logCh = await guild.channels.fetch(cfg.logChannelId).catch(() => null);
      if (logCh && logCh.isTextBased()) {
        await logCh.send(details).catch(() => undefined);
      }
    }
    await dispatchWebhookAlert(cfg.webhookAlertUrl, '🚨 تفعيل حماية Anti-Nuke القصوى', details, 'critical');
  }
}

function buildTicketControlRows(
  cfg: GuildConfig,
  ticket: TicketRecord,
  botClientId?: string
): Array<ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>> {
  const claimEnabled = cfg.ticketClaimEnabled !== false;
  const rows: Array<ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>> = [];
  const botKey = botClientId || discordClient?.user?.id || 'main';
  const emojiMap = ticketControlAppEmojisByBot.get(botKey);

  if (claimEnabled) {
    const claimBtn = new ButtonBuilder()
      .setCustomId('zyro_ticket_claim')
      .setLabel(ticket.claimedById ? 'مستلمة' : 'استلام')
      .setStyle(ButtonStyle.Success)
      .setDisabled(Boolean(ticket.claimedById));
    const claimEmoji = emojiMap?.get('claim');
    if (claimEmoji) {
      claimBtn.setEmoji({ id: claimEmoji.id, name: claimEmoji.name });
    }
    rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(claimBtn));
  }

  const editMenu = new StringSelectMenuBuilder()
    .setCustomId('zyro_ticket_edit_select')
    .setPlaceholder('تعديل التذكرة...');

  const addOpt = (val: string, label: string, fallback: string) => {
    const opt = new StringSelectMenuOptionBuilder().setLabel(label).setValue(val);
    const appEmoji = emojiMap?.get(val);
    if (appEmoji) {
      opt.setEmoji({ id: appEmoji.id, name: appEmoji.name });
    } else {
      opt.setEmoji(fallback);
    }
    return opt;
  };

  if (claimEnabled) {
    editMenu.addOptions(addOpt('transfer', 'تحويل الاستلام', '🔁'));
  }

  editMenu.addOptions(
    addOpt('add', 'اضافة عضو', '➕'),
    addOpt('remove', 'ازالة عضو', '➖'),
    addOpt('rename', 'تغيير الاسم', '✏️'),
    addOpt('close', 'قفل التذكرة', '🔒')
  );

  rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(editMenu));
  return rows;
}

function buildTicketInsideEmbed(
  cfg: GuildConfig,
  section: TicketSection | undefined,
  ticket: TicketRecord
): { embed: EmbedBuilder; files: AttachmentBuilder[] } {
  const emojiPrefix = section && !section.iconUrl && section.emoji ? `${section.emoji} ` : '';
  const embed = new EmbedBuilder()
    .setTitle(section ? `${emojiPrefix}${section.label}` : cfg.ticketPanelTitle)
    .setDescription(cfg.ticketWelcomeMessage || 'هلا بك، اكتب مشكلتك وبيرد عليك الدعم')
    .setColor(parseInt((cfg.ticketPanelColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed)
    .addFields(
      { name: 'العضو', value: `<@${ticket.openerId}>`, inline: true },
      {
        name: 'المستلم',
        value: ticket.claimedById ? `<@${ticket.claimedById}>` : 'ما انستلمت',
        inline: true,
      }
    );

  const files: AttachmentBuilder[] = [];
  const localInside = resolveLocalBannerPath(cfg.ticketInsideBannerUrl);
  if (localInside) {
    const fname = path.basename(localInside);
    files.push(new AttachmentBuilder(localInside, { name: fname }));
    embed.setImage(`attachment://${fname}`);
  }

  return { embed, files };
}

function canClaimTicket(
  member: GuildMember,
  ticket: TicketRecord,
  cfg: GuildConfig
): boolean {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const claimRoles = (cfg.ticketClaimRoleIds || []).filter(Boolean);
  if (claimRoles.length > 0) {
    return claimRoles.some((rid) => member.roles.cache.has(rid));
  }
  return (
    (ticket.supportRoleId ? member.roles.cache.has(ticket.supportRoleId) : false) ||
    member.permissions.has(PermissionFlagsBits.ManageChannels)
  );
}

function checkTicketPermission(
  member: GuildMember | null,
  ticket: TicketRecord | undefined,
  cfg: GuildConfig,
  requireAdminOrClaimer = true
): { ok: boolean; error?: string } {
  if (!member) return { ok: false, error: 'ما قدرت اتحقق من حسابك' };
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return { ok: true };

  const manageRoles = (cfg.ticketManageRoleIds || []).filter(Boolean);
  const hasManageRole = manageRoles.some((rid) => member.roles.cache.has(rid));

  if (!ticket) {
    return hasManageRole || member.permissions.has(PermissionFlagsBits.ManageChannels)
      ? { ok: true }
      : { ok: false, error: 'ذي القناة مو تذكرة' };
  }

  if (manageRoles.length > 0) {
    return hasManageRole
      ? { ok: true }
      : { ok: false, error: 'ما عندك صلاحية تعدل التذكرة' };
  }

  const isStaff =
    (ticket.supportRoleId ? member.roles.cache.has(ticket.supportRoleId) : false) ||
    member.permissions.has(PermissionFlagsBits.ManageChannels);

  if (ticket.claimedById) {
    if (ticket.claimedById === member.id) return { ok: true };
    return {
      ok: false,
      error: `التذكرة مستلمة من <@${ticket.claimedById}>`,
    };
  }

  if (requireAdminOrClaimer && !isStaff) {
    return { ok: false, error: 'ما عندك صلاحية تعدل التذكرة' };
  }

  return { ok: isStaff };
}

async function refreshTicketControlMessage(
  channel: TextBasedChannel,
  cfg: GuildConfig,
  ticket: TicketRecord
): Promise<void> {
  if (!('messages' in channel)) return;
  const msgs = await channel.messages.fetch({ limit: 30 }).catch(() => null);
  if (!msgs) return;
  const botMsg = msgs.find(
    (m) =>
      m.author.id === channel.client.user?.id &&
      m.components.some(
        (row) =>
          'components' in row &&
          row.components.some(
            (c) =>
              'customId' in c &&
              (c.customId === 'zyro_ticket_edit_select' ||
                c.customId === 'zyro_ticket_close' ||
                c.customId === 'zyro_ticket_claim')
          )
      )
  );
  if (!botMsg) return;
  const section = cfg.ticketSections?.find((s) => s.id === ticket.sectionId) || cfg.ticketSections?.[0];
  const baseEmbed = botMsg.embeds[0]
    ? EmbedBuilder.from(botMsg.embeds[0])
    : new EmbedBuilder()
        .setTitle(section ? `${section.emoji ? section.emoji + ' ' : ''}${section.label}` : cfg.ticketPanelTitle)
        .setDescription(cfg.ticketWelcomeMessage || 'هلا بك، اكتب مشكلتك وبيرد عليك الدعم')
        .setColor(parseInt((cfg.ticketPanelColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed);

  baseEmbed.setFields(
    { name: 'العضو', value: `<@${ticket.openerId}>`, inline: true },
    {
      name: 'المستلم',
      value: ticket.claimedById ? `<@${ticket.claimedById}>` : 'ما انستلمت',
      inline: true,
    }
  );

  await ensureTicketControlAppEmojis(channel.client).catch(() => undefined);
  await botMsg
    .edit({
      embeds: [baseEmbed],
      components: buildTicketControlRows(cfg, ticket, channel.client.user?.id),
    })
    .catch(() => undefined);
}

async function generateTicketHtmlTranscript(
  guild: Guild,
  channel: TextBasedChannel,
  ticket: TicketRecord | undefined,
  closerTag: string
): Promise<{ htmlBuffer: Buffer; messageCount: number }> {
  const allMessages: Message[] = [];
  if ('messages' in channel) {
    let before: string | undefined;
    for (let i = 0; i < 2; i++) {
      const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) }).catch(() => null);
      if (!batch || batch.size === 0) break;
      const arr = Array.from(batch.values());
      allMessages.push(...arr);
      before = arr[arr.length - 1]?.id;
      if (batch.size < 100) break;
    }
  }
  allMessages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const chName = 'name' in channel && channel.name ? channel.name : 'ticket';
  const rowsHtml = allMessages
    .map((m) => {
      const time = new Date(m.createdTimestamp).toISOString().replace('T', ' ').slice(0, 19);
      const avatarSrc = m.author.displayAvatarURL({ extension: 'png', size: 64 });
      const safeAvatar = isSafeHttpUrl(avatarSrc) ? escapeHtml(avatarSrc) : '';
      const authorName = escapeHtml(m.member?.displayName || m.author.username);
      const contentHtml = escapeHtml(m.content || '').replace(/\n/g, '<br/>');
      const embedsHtml = m.embeds
        .map((e) => {
          const title = e.title ? `<div class="emb-title">${escapeHtml(e.title)}</div>` : '';
          const desc = e.description ? `<div class="emb-desc">${escapeHtml(e.description).replace(/\n/g, '<br/>')}</div>` : '';
          return title || desc ? `<div class="emb">${title}${desc}</div>` : '';
        })
        .join('');
      const attHtml = Array.from(m.attachments.values())
        .filter((a) => isSafeHttpUrl(a.url))
        .map((a) => `<div class="att"><a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.name || 'attachment')}</a></div>`)
        .join('');
      return `
        <div class="msg">
          ${safeAvatar ? `<img class="av" src="${safeAvatar}" alt="" />` : '<div class="av"></div>'}
          <div class="body">
            <div class="meta">
              <span class="author">${authorName}${m.author.bot ? ' <span class="bot">BOT</span>' : ''}</span>
              <span class="time">${escapeHtml(time)}</span>
            </div>
            ${contentHtml ? `<div class="txt">${contentHtml}</div>` : ''}
            ${embedsHtml}
            ${attHtml}
          </div>
        </div>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>Ticket Transcript - #${escapeHtml(chName)}</title>
  <style>
    body { margin:0; padding:24px; background:#08070F; color:#F1F5F9; font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; }
    .wrap { max-width: 900px; margin: 0 auto; background:#12101E; border:1px solid #3B2063; border-radius:14px; overflow:hidden; }
    .head { padding:20px 24px; background:#19142B; border-bottom:1px solid #3B2063; }
    .head h1 { margin:0 0 10px; font-size:18px; color:#FFFFFF; }
    .grid { display:flex; flex-wrap:wrap; gap:14px; font-size:12px; color:#CBD5E1; }
    .pill { background:#08070F; border:1px solid #3B2063; padding:6px 10px; border-radius:8px; }
    .list { padding:16px 24px; }
    .msg { display:flex; gap:12px; padding:12px 0; border-bottom:1px solid rgba(124,58,237,0.12); }
    .msg:last-child { border-bottom:0; }
    .av { width:36px; height:36px; border-radius:50%; background:#7C3AED; flex-shrink:0; object-fit:cover; }
    .body { flex:1; min-width:0; }
    .meta { display:flex; align-items:center; gap:8px; margin-bottom:4px; }
    .author { font-weight:700; font-size:13px; color:#E9D5FF; }
    .bot { background:#5865F2; color:#fff; font-size:10px; padding:1px 5px; border-radius:4px; }
    .time { font-size:11px; color:#94A3B8; direction:ltr; }
    .txt { font-size:13px; line-height:1.65; color:#F8FAFC; word-break:break-word; }
    .emb { margin-top:6px; padding:10px 12px; background:#08070F; border-right:3px solid #7C3AED; border-radius:6px; font-size:12px; }
    .emb-title { font-weight:700; color:#fff; margin-bottom:4px; }
    .emb-desc { color:#CBD5E1; }
    .att { margin-top:6px; font-size:12px; }
    .att a { color:#A78BFA; text-decoration:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <h1>سجل تذكرة: #${escapeHtml(chName)} — ${escapeHtml(guild.name)}</h1>
      <div class="grid">
        <div class="pill">القسم: ${escapeHtml(ticket?.sectionLabel || 'الدعم')}</div>
        <div class="pill">فاتح التذكرة: ${escapeHtml(ticket?.openerTag || 'غير معروف')}</div>
        <div class="pill">مستلم التذكرة: ${escapeHtml(ticket?.claimedByTag || 'لم تُستلم')}</div>
        <div class="pill">أُغلقت بواسطة: ${escapeHtml(closerTag)}</div>
        <div class="pill">الرسائل: ${allMessages.length}</div>
      </div>
    </div>
    <div class="list">
      ${rowsHtml || '<p style="color:#94A3B8;font-size:13px;">لا توجد رسائل مسجلة في هذه التذكرة.</p>'}
    </div>
  </div>
</body>
</html>`;

  return { htmlBuffer: Buffer.from(html, 'utf8'), messageCount: allMessages.length };
}

async function openTicketChannelForUser(
  guild: NonNullable<Message['guild']>,
  user: User,
  cfg: GuildConfig,
  sectionQuery?: string
): Promise<string> {
  const section: TicketSection | undefined =
    (sectionQuery
      ? cfg.ticketSections?.find(
          (s) => s.id === sectionQuery || s.label.toLowerCase().includes(sectionQuery.toLowerCase())
        )
      : undefined) || cfg.ticketSections?.[0];
  const cleanUser = user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'member';
  const channelName = `ticket-${cleanUser}-${Math.floor(100 + Math.random() * 900)}`;

  const overwrites: Array<{ id: string; allow?: bigint[]; deny?: bigint[] }> = [
    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: guild.members.me!.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
      ],
    },
  ];
  const staffRoleIds = Array.from(
    new Set(
      [
        section?.supportRoleId || '',
        ...(cfg.ticketClaimRoleIds || []),
        ...(cfg.ticketManageRoleIds || []),
      ].filter(Boolean)
    )
  );

  for (const rid of staffRoleIds) {
    overwrites.push({
      id: rid,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
      ],
    });
  }

  const createdCh = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: section?.categoryId || undefined,
    permissionOverwrites: overwrites,
  });

  const ticket: TicketRecord = {
    channelId: createdCh.id,
    guildId: guild.id,
    sectionId: section?.id || 'default',
    sectionLabel: section?.label || 'الدعم',
    openerId: user.id,
    openerTag: user.username,
    supportRoleId: section?.supportRoleId || '',
    createdAt: new Date().toISOString(),
  };
  ticketRecords.set(createdCh.id, ticket);
  persistTickets();

  await ensureTicketControlAppEmojis(guild.client).catch(() => undefined);
  const { embed: insideEmbed, files } = buildTicketInsideEmbed(cfg, section, ticket);
  const controlRows = buildTicketControlRows(cfg, ticket, guild.client.user?.id);

  const mentionRoleId = section?.supportRoleId || cfg.ticketClaimRoleIds?.[0] || '';
  const roleMention = mentionRoleId ? ` <@&${mentionRoleId}>` : '';
  await createdCh.send({
    content: `<@${user.id}>${roleMention}`,
    embeds: [insideEmbed],
    components: controlRows,
    files,
  });

  return createdCh.id;
}

async function performClaimTicket(
  guild: Guild,
  channel: TextBasedChannel,
  actor: GuildMember,
  cfg: GuildConfig
): Promise<string> {
  const ticket = ticketRecords.get(channel.id);
  if (!ticket) return 'ذي القناة مو تذكرة';
  if (cfg.ticketClaimEnabled === false) return 'الاستلام مقفل بالاعدادات';

  if (!canClaimTicket(actor, ticket, cfg)) {
    return 'ما تقدر تستلم التذكرة';
  }
  if (ticket.claimedById) return `التذكرة مستلمة من <@${ticket.claimedById}>`;

  ticket.claimedById = actor.id;
  ticket.claimedByTag = actor.user.username;
  ticketRecords.set(channel.id, ticket);
  persistTickets();

  if ('permissionOverwrites' in channel) {
    const readOnlyRoles = Array.from(
      new Set([ticket.supportRoleId, ...(cfg.ticketClaimRoleIds || [])].filter(Boolean))
    );
    for (const rid of readOnlyRoles) {
      await channel.permissionOverwrites
        .edit(rid, {
          ViewChannel: true,
          SendMessages: false,
          ReadMessageHistory: true,
        })
        .catch(() => undefined);
    }
    await channel.permissionOverwrites
      .edit(actor.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true,
      })
      .catch(() => undefined);
  }

  await refreshTicketControlMessage(channel, cfg, ticket);
  return `استلمها <@${actor.id}>`;
}

async function performTransferTicket(
  channel: TextBasedChannel,
  actor: GuildMember,
  newClaimer: GuildMember,
  cfg: GuildConfig
): Promise<string> {
  const ticket = ticketRecords.get(channel.id);
  if (!ticket) return 'ذي القناة مو تذكرة';
  const perm = checkTicketPermission(actor, ticket, cfg, true);
  if (!perm.ok) return perm.error!;

  const prevId = ticket.claimedById;
  ticket.claimedById = newClaimer.id;
  ticket.claimedByTag = newClaimer.user.username;
  ticketRecords.set(channel.id, ticket);
  persistTickets();

  if ('permissionOverwrites' in channel) {
    const readOnlyRoles = Array.from(
      new Set([ticket.supportRoleId, ...(cfg.ticketClaimRoleIds || [])].filter(Boolean))
    );
    for (const rid of readOnlyRoles) {
      await channel.permissionOverwrites
        .edit(rid, { ViewChannel: true, SendMessages: false, ReadMessageHistory: true })
        .catch(() => undefined);
    }
    if (prevId && prevId !== newClaimer.id) {
      await channel.permissionOverwrites.delete(prevId).catch(() => undefined);
    }
    await channel.permissionOverwrites
      .edit(newClaimer.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true,
      })
      .catch(() => undefined);
  }

  await refreshTicketControlMessage(channel, cfg, ticket);
  return `تحولت التذكرة لـ <@${newClaimer.id}>`;
}

async function performAddOrRemoveUserTicket(
  channel: TextBasedChannel,
  actor: GuildMember,
  target: GuildMember,
  cfg: GuildConfig,
  mode: 'add' | 'remove'
): Promise<string> {
  const ticket = ticketRecords.get(channel.id);
  const perm = checkTicketPermission(actor, ticket, cfg, true);
  if (!perm.ok) return perm.error!;

  if (!('permissionOverwrites' in channel)) return 'ما اقدر اعدل صلاحيات الروم';
  if (mode === 'add') {
    await channel.permissionOverwrites.edit(target.id, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
      AttachFiles: true,
    });
    return `انضاف <@${target.id}>`;
  } else {
    if (ticket && target.id === ticket.openerId) {
      return 'ما تقدر تشيل صاحب التذكرة';
    }
    await channel.permissionOverwrites.delete(target.id).catch(() => undefined);
    return `انشال <@${target.id}>`;
  }
}

async function performRenameTicket(
  channel: TextBasedChannel,
  actor: GuildMember,
  cfg: GuildConfig,
  rawName: string
): Promise<string> {
  const ticket = ticketRecords.get(channel.id);
  const perm = checkTicketPermission(actor, ticket, cfg, true);
  if (!perm.ok) return perm.error!;

  const clean = rawName
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u0600-\u06ff_-]/g, '')
    .slice(0, 60);
  if (!clean) return 'اكتب اسم واضح';
  if ('setName' in channel) {
    await channel.setName(clean);
    return `تغير الاسم لـ #${clean}`;
  }
  return 'ما قدرت اغير الاسم';
}

async function performCloseTicket(
  guild: Guild,
  channel: TextBasedChannel,
  closer: GuildMember,
  cfg: GuildConfig
): Promise<string> {
  const ticket = ticketRecords.get(channel.id);
  const isOpener = ticket && closer.id === ticket.openerId;
  if (!isOpener) {
    const perm = checkTicketPermission(closer, ticket, cfg, false);
    if (!perm.ok && !closer.permissions.has(PermissionFlagsBits.Administrator)) {
      return perm.error || 'ما عندك صلاحية تقفل التذكرة';
    }
  }

  const chName = 'name' in channel && channel.name ? channel.name : 'ticket';
  const { htmlBuffer, messageCount } = await generateTicketHtmlTranscript(guild, channel, ticket, closer.user.username);

  const logChannelId = cfg.ticketLogChannelId || '';
  if (logChannelId) {
    const logCh = await guild.channels.fetch(logChannelId).catch(() => null);
    if (logCh && logCh.isTextBased()) {
      const logEmbed = new EmbedBuilder()
        .setTitle(`تذكرة #${chName}`)
        .setColor(0x7c3aed)
        .addFields(
          { name: 'القسم', value: ticket?.sectionLabel || 'الدعم', inline: true },
          { name: 'العضو', value: ticket ? `<@${ticket.openerId}>` : 'غير مسجل', inline: true },
          {
            name: 'المستلم',
            value: ticket?.claimedById ? `<@${ticket.claimedById}>` : 'ما انستلمت',
            inline: true,
          },
          { name: 'قفلها', value: `<@${closer.id}>`, inline: true },
          { name: 'الرسائل', value: String(messageCount), inline: true }
        )
        .setTimestamp();
      const htmlFile = new AttachmentBuilder(htmlBuffer, { name: `transcript-${chName}.html` });
      await logCh.send({ embeds: [logEmbed], files: [htmlFile] }).catch(() => undefined);
    }
  }

  broadcastEvent({
    id: `evt_${Date.now()}`,
    guildId: guild.id,
    eventType: 'TICKET_CLOSED',
    actor: closer.user.username,
    target: `#${chName}`,
    details: `قفل #${chName} (${ticket?.claimedByTag || 'بدون مستلم'})`,
    severity: 'info',
    channel: `#${chName}`,
    createdAt: new Date().toISOString(),
  });

  ticketRecords.delete(channel.id);
  persistTickets();

  setTimeout(() => {
    if ('delete' in channel) {
      channel.delete().catch(() => undefined);
    }
  }, 4000);

  return 'بتتقفل التذكرة الحين...';
}

async function executeSystemCommand(params: {
  cmdName: string;
  cfg: GuildConfig;
  guild: NonNullable<Message['guild']>;
  channel: TextBasedChannel;
  member: GuildMember | null;
  author: Message['author'];
  targetMember: GuildMember | null;
  targetRoleId?: string;
  subcommand?: string;
  stringArg?: string;
  args: string[];
  replyFn: (payload: string | { embeds?: EmbedBuilder[]; content?: string }) => Promise<void>;
}): Promise<void> {
  const { cmdName, cfg, guild, channel, member, author, targetMember, targetRoleId, subcommand, stringArg, args, replyFn } = params;
  const ov = cfg.commandOverrides?.[cmdName];

  const permMap: Record<string, CommandRequiredPermission> = {
    ban: 'ban_members',
    kick: 'kick_members',
    mute: 'moderate_members',
    clear: 'manage_messages',
    lock: 'manage_channels',
    unlock: 'manage_channels',
    role: 'manage_roles',
    userinfo: 'none',
    serverinfo: 'none',
  };

  if (!hasCommandAccess(member, ov?.allowedRoleIds, permMap[cmdName] || 'none')) {
    await replyFn('ما عندك صلاحية');
    return;
  }

  const reason = args.slice(1).join(' ').trim() || 'من الادارة';
  const chName = 'name' in channel && channel.name ? `#${channel.name}` : '#channel';
  const tplCtx = {
    userMention: `<@${author.id}>`,
    username: author.username,
    targetMention: targetMember ? `<@${targetMember.id}>` : `<@${author.id}>`,
    serverName: guild.name,
    memberCount: guild.memberCount,
    channelName: chName,
    argsText: args.join(' '),
    reason,
  };

  if (cmdName === 'serverinfo') {
    if (ov?.customResponse?.trim()) {
      await replyFn(renderTemplate(ov.customResponse, tplCtx));
      return;
    }
    const embed = new EmbedBuilder()
      .setTitle(guild.name)
      .setColor(0x7c3aed)
      .addFields(
        { name: 'الأعضاء', value: String(guild.memberCount), inline: true },
        { name: 'الرومات', value: String(guild.channels.cache.size), inline: true },
        { name: 'الرتب', value: String(guild.roles.cache.size), inline: true }
      );
    await replyFn({ embeds: [embed] });
  } else if (cmdName === 'userinfo') {
    const who = targetMember || member;
    if (ov?.customResponse?.trim()) {
      await replyFn(renderTemplate(ov.customResponse, tplCtx));
      return;
    }
    const embed = new EmbedBuilder()
      .setTitle(who?.user.username || author.username)
      .setColor(0x7c3aed)
      .addFields(
        { name: 'الايدي', value: who?.id || author.id, inline: true },
        {
          name: 'دخل السيرفر',
          value: who?.joinedAt ? `<t:${Math.floor(who.joinedAt.getTime() / 1000)}:R>` : '—',
          inline: true,
        },
        {
          name: 'الحساب من',
          value: `<t:${Math.floor((who?.user || author).createdAt.getTime() / 1000)}:R>`,
          inline: true,
        }
      );
    await replyFn({ embeds: [embed] });
  } else if (cmdName === 'clear') {
    const amount = Math.min(100, Math.max(1, Number(args[0]) || ov?.defaultAmount || 10));
    if ('bulkDelete' in channel) {
      const deleted = await channel.bulkDelete(amount, true).catch(() => null);
      const msg = ov?.customResponse?.trim()
        ? renderTemplate(ov.customResponse, tplCtx)
        : `انمسحت ${deleted ? deleted.size : amount} رسالة`;
      await replyFn(msg);
    }
  } else if (cmdName === 'lock') {
    if ('permissionOverwrites' in channel) {
      await channel.permissionOverwrites.edit(guild.id, { SendMessages: false });
      await replyFn(ov?.customResponse?.trim() ? renderTemplate(ov.customResponse, tplCtx) : 'تقفل الروم');
    }
  } else if (cmdName === 'unlock') {
    if ('permissionOverwrites' in channel) {
      await channel.permissionOverwrites.edit(guild.id, { SendMessages: true });
      await replyFn(ov?.customResponse?.trim() ? renderTemplate(ov.customResponse, tplCtx) : 'انفتح الروم');
    }
  } else if (cmdName === 'mute') {
    if (!targetMember) {
      await replyFn('منشن الشخص اول');
      return;
    }
    if (!targetMember.moderatable) {
      await replyFn('ما اقدر اسكته، رتبته اعلى');
      return;
    }
    const mins = Math.min(40320, Math.max(1, Number(args[1]) || ov?.durationMinutes || 10));
    await targetMember.timeout(mins * 60 * 1000, reason);
    await replyFn(
      ov?.customResponse?.trim()
        ? renderTemplate(ov.customResponse, tplCtx)
        : `تسكيت <@${targetMember.id}> ${mins} دقيقة`
    );
  } else if (cmdName === 'kick') {
    if (!targetMember) {
      await replyFn('منشن الشخص اول');
      return;
    }
    if (!targetMember.kickable) {
      await replyFn('ما اقدر اطرده، رتبته اعلى');
      return;
    }
    await targetMember.kick(reason);
    await replyFn(
      ov?.customResponse?.trim()
        ? renderTemplate(ov.customResponse, tplCtx)
        : `انطرد <@${targetMember.id}>`
    );
  } else if (cmdName === 'ban') {
    if (!targetMember) {
      await replyFn('منشن الشخص اول');
      return;
    }
    if (!targetMember.bannable) {
      await replyFn('ما اقدر احظره، رتبته اعلى');
      return;
    }
    await targetMember.ban({ reason });
    await replyFn(
      ov?.customResponse?.trim()
        ? renderTemplate(ov.customResponse, tplCtx)
        : `انحظر <@${targetMember.id}>`
    );
  } else if (cmdName === 'role') {
    if (!targetMember) {
      await replyFn('منشن الشخص اول');
      return;
    }
    const roleObj = targetRoleId
      ? guild.roles.cache.get(targetRoleId)
      : guild.roles.cache.find((r) => args.slice(1).join(' ').toLowerCase().includes(r.name.toLowerCase()));
    if (!roleObj) {
      await replyFn('حدد الرتبة صح');
      return;
    }
    if (targetMember.roles.cache.has(roleObj.id)) {
      await targetMember.roles.remove(roleObj);
      await replyFn(`شلت رتبة ${roleObj.name} من <@${targetMember.id}>`);
    } else {
      await targetMember.roles.add(roleObj);
      await replyFn(`اعطيت <@${targetMember.id}> رتبة ${roleObj.name}`);
    }
  }
}

async function executeCustomCommand(params: {
  custom: CustomCommand;
  cfg: GuildConfig;
  guild: NonNullable<Message['guild']>;
  channel: TextBasedChannel;
  member: GuildMember | null;
  author: Message['author'];
  targetMember: GuildMember | null;
  argsText: string;
  nameArg?: string;
  canAwaitPrompt?: boolean;
  replyFn: (payload: string | { embeds?: EmbedBuilder[]; content?: string }) => Promise<void>;
}): Promise<void> {
  const { custom, cfg, guild, channel, member, author, targetMember, argsText, nameArg, canAwaitPrompt, replyFn } = params;

  if (!hasCommandAccess(member, custom.allowedRoleIds, custom.requiredPermission || 'none')) {
    await replyFn('ما عندك صلاحية');
    return;
  }

  const chName = 'name' in channel && channel.name ? `#${channel.name}` : '#channel';
  const actionTarget = targetMember || member;
  const colorNum = parseInt((custom.embedColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;

  const resolveCreationName = async (): Promise<string | null> => {
    const cleanDirect = (nameArg || argsText.replace(/<@!?\d+>/g, '').trim()).slice(0, 80);
    if (cleanDirect) return cleanDirect;
    if (custom.nameInputMode === 'required' && canAwaitPrompt && 'awaitMessages' in channel && 'send' in channel) {
      await channel.send(
        `<@${author.id}> ${custom.namePromptText?.trim() || 'وش الاسم اللي تبيه؟ (اكتب الغاء لو بطلت)'}`
      );
      const collected = await channel
        .awaitMessages({
          filter: (m) => m.author.id === author.id,
          max: 1,
          time: 45000,
        })
        .catch(() => null);
      const replyText = collected?.first()?.content.trim();
      if (!replyText || ['إلغاء', 'الغاء', 'cancel'].includes(replyText.toLowerCase())) {
        await replyFn('تمام، كنسلت');
        return null;
      }
      return replyText.slice(0, 80);
    }
    return (custom.defaultTargetName || `${custom.name}-${author.username}`).slice(0, 80);
  };

  let createdRoleMention = '';
  let createdChannelMention = '';
  let resolvedTargetName = '';

  const buildRendered = () =>
    renderTemplate(custom.responseTemplate || 'تم', {
      userMention: `<@${author.id}>`,
      username: author.username,
      targetMention: targetMember ? `<@${targetMember.id}>` : `<@${author.id}>`,
      serverName: guild.name,
      memberCount: guild.memberCount,
      channelName: chName,
      argsText,
      createdRoleMention,
      createdChannelMention,
      targetName: resolvedTargetName,
    });

  switch (custom.actionType) {
    case 'reply_text': {
      await replyFn(buildRendered());
      break;
    }
    case 'reply_embed': {
      const embed = new EmbedBuilder()
        .setTitle(custom.embedTitle || custom.name)
        .setDescription(buildRendered())
        .setColor(colorNum);
      await replyFn({ embeds: [embed] });
      break;
    }
    case 'dm_user': {
      const dest = targetMember?.user || author;
      await dest.send(buildRendered()).catch(() => undefined);
      await replyFn(`ارسلت لـ <@${dest.id}> بالخاص`);
      break;
    }
    case 'give_role': {
      if (!custom.targetRoleId || !actionTarget) {
        await replyFn('منشن الشخص او تأكد من الرتبة');
        return;
      }
      await actionTarget.roles.add(custom.targetRoleId);
      await replyFn(buildRendered());
      break;
    }
    case 'remove_role': {
      if (!custom.targetRoleId || !actionTarget) {
        await replyFn('منشن الشخص او تأكد من الرتبة');
        return;
      }
      await actionTarget.roles.remove(custom.targetRoleId);
      await replyFn(buildRendered());
      break;
    }
    case 'toggle_role': {
      if (!custom.targetRoleId || !actionTarget) {
        await replyFn('تأكد من الرتبة بالاعدادات');
        return;
      }
      if (actionTarget.roles.cache.has(custom.targetRoleId)) {
        await actionTarget.roles.remove(custom.targetRoleId);
      } else {
        await actionTarget.roles.add(custom.targetRoleId);
      }
      await replyFn(buildRendered());
      break;
    }
    case 'timeout_member': {
      if (!targetMember || !targetMember.moderatable) {
        await replyFn('منشن شخص اقدر اسكته');
        return;
      }
      const mins = Math.min(40320, Math.max(1, custom.durationMinutes || 10));
      await targetMember.timeout(mins * 60 * 1000, `امر: ${custom.name}`);
      await replyFn(buildRendered());
      break;
    }
    case 'kick_member': {
      if (!targetMember || !targetMember.kickable) {
        await replyFn('منشن شخص اقدر اطرده');
        return;
      }
      await targetMember.kick(`امر: ${custom.name}`);
      await replyFn(buildRendered());
      break;
    }
    case 'ban_member': {
      if (!targetMember || !targetMember.bannable) {
        await replyFn('منشن شخص اقدر احظره');
        return;
      }
      await targetMember.ban({ reason: `امر: ${custom.name}` });
      await replyFn(buildRendered());
      break;
    }
    case 'clear_messages': {
      const amount = Math.min(100, Math.max(1, custom.amount || 10));
      if ('bulkDelete' in channel) {
        await channel.bulkDelete(amount, true).catch(() => undefined);
      }
      await replyFn(buildRendered());
      break;
    }
    case 'slowmode': {
      const secs = Math.min(21600, Math.max(0, custom.durationMinutes || 5));
      if ('setRateLimitPerUser' in channel) {
        await channel.setRateLimitPerUser(secs);
      }
      await replyFn(buildRendered());
      break;
    }
    case 'lock_channel': {
      if ('permissionOverwrites' in channel) {
        await channel.permissionOverwrites.edit(guild.id, { SendMessages: false });
      }
      await replyFn(buildRendered());
      break;
    }
    case 'unlock_channel': {
      if ('permissionOverwrites' in channel) {
        await channel.permissionOverwrites.edit(guild.id, { SendMessages: true });
      }
      await replyFn(buildRendered());
      break;
    }
    case 'announce_channel': {
      const destId = custom.targetChannelId || channel.id;
      const dest = await guild.channels.fetch(destId).catch(() => null);
      if (dest && dest.isTextBased()) {
        const embed = new EmbedBuilder()
          .setTitle(custom.embedTitle || custom.name)
          .setDescription(buildRendered())
          .setColor(colorNum);
        await dest.send({ embeds: [embed] });
        if (dest.id !== channel.id) {
          await replyFn(`انرسل في <#${dest.id}>`);
        }
      }
      break;
    }
    case 'create_role': {
      const roleName = await resolveCreationName();
      if (!roleName) return;
      resolvedTargetName = roleName;
      const roleColorNum = parseInt((custom.roleColor || custom.embedColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
      const newRole = await guild.roles.create({
        name: roleName,
        color: roleColorNum,
        reason: `Zyro custom command: ${custom.name}`,
      });
      createdRoleMention = `<@&${newRole.id}>`;
      if (custom.assignCreatedRole !== false && actionTarget) {
        await actionTarget.roles.add(newRole).catch(() => undefined);
      }
      await replyFn(
        custom.responseTemplate?.trim()
          ? buildRendered()
          : `سويت رتبة ${createdRoleMention}`
      );
      break;
    }
    case 'create_channel': {
      const chRawName = await resolveCreationName();
      if (!chRawName) return;
      resolvedTargetName = chRawName;
      const chSlug =
        chRawName
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^a-z0-9\u0600-\u06ff_-]/g, '')
          .slice(0, 80) || 'new-room';
      const overwrites: Array<{ id: string; allow?: bigint[]; deny?: bigint[] }> = [];
      if (custom.channelPrivate) {
        overwrites.push({ id: guild.id, deny: [PermissionFlagsBits.ViewChannel] });
        if (guild.members.me) {
          overwrites.push({
            id: guild.members.me.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ManageChannels,
            ],
          });
        }
        if (actionTarget) {
          overwrites.push({
            id: actionTarget.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              ...(custom.channelReadOnly ? [] : [PermissionFlagsBits.SendMessages]),
              PermissionFlagsBits.ReadMessageHistory,
            ],
          });
        }
        if (custom.targetRoleId) {
          overwrites.push({
            id: custom.targetRoleId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              ...(custom.channelReadOnly ? [] : [PermissionFlagsBits.SendMessages]),
              PermissionFlagsBits.ReadMessageHistory,
            ],
          });
        }
      } else if (custom.channelReadOnly) {
        overwrites.push({
          id: guild.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
          deny: [PermissionFlagsBits.SendMessages],
        });
      }

      const newCh = await guild.channels.create({
        name: chSlug,
        type: ChannelType.GuildText,
        parent: custom.targetCategoryId || undefined,
        permissionOverwrites: overwrites.length > 0 ? overwrites : undefined,
        reason: `Zyro custom command: ${custom.name}`,
      });
      createdChannelMention = `<#${newCh.id}>`;
      await replyFn(
        custom.responseTemplate?.trim()
          ? buildRendered()
          : `سويت روم ${createdChannelMention}`
      );
      break;
    }
    case 'create_role_and_channel': {
      const targetName = await resolveCreationName();
      if (!targetName) return;
      resolvedTargetName = targetName;
      const roleColorNum = parseInt((custom.roleColor || custom.embedColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
      const newRole = await guild.roles.create({
        name: targetName,
        color: roleColorNum,
        reason: `Zyro custom command: ${custom.name}`,
      });
      createdRoleMention = `<@&${newRole.id}>`;
      if (custom.assignCreatedRole !== false && actionTarget) {
        await actionTarget.roles.add(newRole).catch(() => undefined);
      }
      const chSlug =
        targetName
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^a-z0-9\u0600-\u06ff_-]/g, '')
          .slice(0, 80) || 'private-room';
      const overwrites: Array<{ id: string; allow?: bigint[]; deny?: bigint[] }> = [];
      if (custom.channelPrivate !== false) {
        overwrites.push({ id: guild.id, deny: [PermissionFlagsBits.ViewChannel] });
        if (guild.members.me) {
          overwrites.push({
            id: guild.members.me.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ManageChannels,
            ],
          });
        }
        overwrites.push({
          id: newRole.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            ...(custom.channelReadOnly ? [] : [PermissionFlagsBits.SendMessages]),
            PermissionFlagsBits.ReadMessageHistory,
          ],
        });
        if (actionTarget) {
          overwrites.push({
            id: actionTarget.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              ...(custom.channelReadOnly ? [] : [PermissionFlagsBits.SendMessages]),
              PermissionFlagsBits.ReadMessageHistory,
            ],
          });
        }
      }
      const newCh = await guild.channels.create({
        name: chSlug,
        type: ChannelType.GuildText,
        parent: custom.targetCategoryId || undefined,
        permissionOverwrites: overwrites.length > 0 ? overwrites : undefined,
        reason: `Zyro custom command: ${custom.name}`,
      });
      createdChannelMention = `<#${newCh.id}>`;
      await replyFn(
        custom.responseTemplate?.trim()
          ? buildRendered()
          : `سويت الرتبة ${createdRoleMention} والروم ${createdChannelMention}`
      );
      break;
    }
    case 'ai_reply': {
      const ai = getGeminiClient();
      if (!ai) {
        await replyFn('الذكاء الاصطناعي مو شغال الحين');
        return;
      }
      const promptText = argsText.trim() || custom.responseTemplate || custom.description;
      const aiRes = await callGeminiWithRetry(ai, {
        contents: promptText,
        systemInstruction:
          custom.responseTemplate ||
          'رد باختصار وبطبيعية كأنك شخص عادي يسولف بالديسكورد بدون رسمية زايدة أو مقدمات طويلة.',
      });
      await replyFn((aiRes.text || 'ما فهمت عليك، عيدها لاهنت').slice(0, 1900));
      break;
    }
    default: {
      await replyFn(buildRendered());
    }
  }

  broadcastEvent({
    id: `evt_${Date.now()}`,
    guildId: cfg.guildId,
    eventType: 'COMMAND_EXECUTED',
    actor: author.username,
    target: custom.name,
    details: `نفّذ ${author.username} الأمر ${cfg.prefix || '!'}${custom.name}`,
    severity: 'info',
    channel: chName,
    createdAt: new Date().toISOString(),
  });
}

async function applyAutoRolesOnMember(
  member: GuildMember,
  cfg: GuildConfig
): Promise<void> {
  const ar = cfg.autoRole;
  const isBot = member.user.bot;

  const toAssign = new Set<string>();

  if (ar?.enabled) {
    if (isBot) {
      for (const rid of ar.botRoleIds || []) {
        if (isValidSnowflake(rid)) toAssign.add(rid);
      }
      if (!ar.ignoreBots) {
        for (const rid of ar.humanRoleIds || []) {
          if (isValidSnowflake(rid)) toAssign.add(rid);
        }
        if (isValidSnowflake(cfg.autoRoleId)) toAssign.add(cfg.autoRoleId);
      }
    } else {
      for (const rid of ar.humanRoleIds || []) {
        if (isValidSnowflake(rid)) toAssign.add(rid);
      }
      if (isValidSnowflake(cfg.autoRoleId)) toAssign.add(cfg.autoRoleId);
      if (ar.restoreOnRejoin) {
        const saved = memberSavedRoles.get(`${member.guild.id}:${member.id}`) || [];
        for (const rid of saved) {
          if (isValidSnowflake(rid)) toAssign.add(rid);
        }
      }
    }
  } else if (!isBot && isValidSnowflake(cfg.autoRoleId)) {
    toAssign.add(cfg.autoRoleId);
  }

  if (toAssign.size === 0) return;

  const validRoles: string[] = [];
  const me = member.guild.members.me;
  for (const rid of toAssign) {
    const role = member.guild.roles.cache.get(rid) || (await member.guild.roles.fetch(rid).catch(() => null));
    if (!role || role.managed || role.id === member.guild.id) continue;
    if (me && role.position >= me.roles.highest.position) continue;
    validRoles.push(role.id);
  }
  if (validRoles.length === 0) return;

  const delayMs = Math.min(300, Math.max(0, Number(ar?.delaySeconds || 0))) * 1000;
  const runAssign = async () => {
    const freshMember = await member.guild.members.fetch(member.id).catch(() => null);
    if (!freshMember) return;
    await freshMember.roles.add(validRoles, 'Zyro Auto Role').catch(() => undefined);
    if (ar?.logChannelId && isValidSnowflake(ar.logChannelId)) {
      const logCh = await member.guild.channels.fetch(ar.logChannelId).catch(() => null);
      if (logCh && logCh.isTextBased()) {
        const mentions = validRoles.map((r) => `<@&${r}>`).join(' ، ');
        await logCh.send(`انضافت لـ <@${member.id}>: ${mentions}`).catch(() => undefined);
      }
    }
  };

  if (delayMs > 0) {
    setTimeout(() => {
      void runAssign();
    }, delayMs);
  } else {
    await runAssign();
  }
}

function formatTempVoiceName(template: string, member: GuildMember, count: number): string {
  const base = (template || '{user} Voice').trim();
  const displayName = member.displayName || member.user.globalName || member.user.username;
  const rendered = base
    .replace(/\{user\}/g, displayName)
    .replace(/\{username\}/g, member.user.username)
    .replace(/\{count\}/g, String(count))
    .slice(0, 90);
  return rendered || `${displayName} Voice`;
}

function canManageTempVoice(
  actor: GuildMember | null,
  record: TempVoiceRecord,
  cfg: GuildConfig
): boolean {
  if (!actor) return false;
  if (record.ownerId === actor.id) return true;
  if (actor.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const staff = cfg.tempVoice?.staffRoleIds || [];
  return staff.some((rid) => actor.roles.cache.has(rid));
}

const TEMP_VOICE_MENU_OPTIONS: Array<{
  value: string;
  label: string;
  emojiName: string;
  file: string;
  fallbackEmoji: string;
}> = [
  { value: 'rename', label: 'تغيير الاسم', emojiName: 'zyro_tv_rename', file: '01_rename_08dd9a67.png', fallbackEmoji: '✏️' },
  { value: 'limit', label: 'عدد الأعضاء', emojiName: 'zyro_tv_limit', file: '02_member_limit_193e2030.png', fallbackEmoji: '👥' },
  { value: 'lock', label: 'قفل الروم', emojiName: 'zyro_tv_lock', file: '03_lock_8f083be8.png', fallbackEmoji: '🔒' },
  { value: 'unlock', label: 'فتح الروم', emojiName: 'zyro_tv_unlock', file: '04_unlock_915bd5d4.png', fallbackEmoji: '🔓' },
  { value: 'hide', label: 'إخفاء الروم', emojiName: 'zyro_tv_hide', file: '05_hide_cdaf1a0d.png', fallbackEmoji: '🙈' },
  { value: 'show', label: 'إظهار الروم', emojiName: 'zyro_tv_show', file: '06_show_42cfb464.png', fallbackEmoji: '👁️' },
  { value: 'permit', label: 'السماح لعضو', emojiName: 'zyro_tv_permit', file: '07_allow_member_0eab6ea1.png', fallbackEmoji: '✅' },
  { value: 'reject', label: 'منع عضو', emojiName: 'zyro_tv_reject', file: '08_ban_367af0d5.png', fallbackEmoji: '⛔' },
  { value: 'kick', label: 'طرد من الروم', emojiName: 'zyro_tv_kick', file: '09_kick_voice_a853df81.png', fallbackEmoji: '👢' },
  { value: 'transfer', label: 'نقل الملكية', emojiName: 'zyro_tv_transfer', file: '10_transfer_owner_a8e4bbfc.png', fallbackEmoji: '🔁' },
  { value: 'claim', label: 'استلام الروم', emojiName: 'zyro_tv_claim', file: '11_take_ownership_e3b77efe.png', fallbackEmoji: '👑' },
  { value: 'bitrate', label: 'جودة الصوت', emojiName: 'zyro_tv_bitrate', file: '12_bitrate_c5b948eb.png', fallbackEmoji: '🎧' },
  { value: 'region', label: 'تغيير السيرفر الصوتي', emojiName: 'zyro_tv_region', file: '13_region_e7b2c809.png', fallbackEmoji: '🌍' },
  { value: 'mute_member', label: 'كتم مايك عضو', emojiName: 'zyro_tv_mute_member', file: '14_mute_member_mic_f1a35b57.png', fallbackEmoji: '🔇' },
  { value: 'unmute_member', label: 'فك مايك عضو', emojiName: 'zyro_tv_unmute_member', file: '15_unmute_member_mic_96dd1d61.png', fallbackEmoji: '🎙️' },
  { value: 'deafen_member', label: 'كتم سماعة عضو', emojiName: 'zyro_tv_deafen_member', file: '16_deafen_member_493546c1.png', fallbackEmoji: '🔕' },
  { value: 'undeafen_member', label: 'فك سماعة عضو', emojiName: 'zyro_tv_undeafen_member', file: '17_undeafen_member_a81a1fd6.png', fallbackEmoji: '🔊' },
  { value: 'mute_all', label: 'كتم الكل', emojiName: 'zyro_tv_mute_all', file: '18_mute_all_mic_b7bfe908.png', fallbackEmoji: '🛑' },
  { value: 'unmute_all', label: 'فك كتم الكل', emojiName: 'zyro_tv_unmute_all', file: '19_unmute_all_mic_6c7e6857.png', fallbackEmoji: '🟢' },
  { value: 'slowmode', label: 'الوضع البطيء للشات', emojiName: 'zyro_tv_slowmode', file: '20_slowmode_8141dbcc.png', fallbackEmoji: '⏱️' },
  { value: 'waiting_room', label: 'روم انتظار', emojiName: 'zyro_tv_waiting_room', file: '21_waiting_room_7bbd65dd.png', fallbackEmoji: '🚪' },
  { value: 'reset_perms', label: 'إعادة ضبط الصلاحيات', emojiName: 'zyro_tv_reset_perms', file: '22_reset_permissions_ec278f3a.png', fallbackEmoji: '♻️' },
  { value: 'delete_room', label: 'حذف الروم', emojiName: 'zyro_tv_delete_room', file: '23_delete_room_742125c4.png', fallbackEmoji: '🗑️' },
];

const tempVoiceAppEmojisByBot = new Map<string, Map<string, { id: string; name: string }>>();
const tempVoiceEmojiSyncPromises = new Map<string, Promise<void>>();

async function ensureTempVoiceAppEmojis(client: Client | null): Promise<void> {
  if (!client || !client.isReady()) return;
  const botKey = client.user?.id || 'main';
  let map = tempVoiceAppEmojisByBot.get(botKey);
  if (!map) {
    map = new Map();
    tempVoiceAppEmojisByBot.set(botKey, map);
  }
  if (map.size >= TEMP_VOICE_MENU_OPTIONS.length) return;
  const inFlight = tempVoiceEmojiSyncPromises.get(botKey);
  if (inFlight) {
    await inFlight;
    return;
  }

  const task = (async () => {
    try {
      const app = await client.application?.fetch().catch(() => client.application);
      if (!app) return;
      const existing = await app.emojis.fetch().catch(() => null);
      const byName = new Map<string, { id: string; name: string }>();
      if (existing) {
        for (const em of existing.values()) {
          if (em.name) byName.set(em.name, { id: em.id, name: em.name });
        }
      }

      for (const opt of TEMP_VOICE_MENU_OPTIONS) {
        const found = byName.get(opt.emojiName);
        if (found) {
          map!.set(opt.value, found);
          continue;
        }
        const iconPath = path.resolve(__dirname, 'public', 'assets', 'aistudio', opt.file);
        if (!fs.existsSync(iconPath)) continue;
        try {
          const buf = fs.readFileSync(iconPath);
          const created = await app.emojis.create({ attachment: buf, name: opt.emojiName });
          if (created?.id) {
            map!.set(opt.value, { id: created.id, name: created.name || opt.emojiName });
          }
        } catch {
          // fallback to unicode emoji if Discord limits or transient error occurs
        }
      }
    } finally {
      tempVoiceEmojiSyncPromises.delete(botKey);
    }
  })();

  tempVoiceEmojiSyncPromises.set(botKey, task);
  await task;
}

function buildTempVoicePanelPayload(cfg: GuildConfig, record: TempVoiceRecord, vc?: VoiceChannel | null) {
  const tv = cfg.tempVoice || createDefaultTempVoiceSettings();
  const colorNum = parseInt((tv.panelColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;

  const limitText = vc ? (vc.userLimit > 0 ? String(vc.userLimit) : 'مفتوح') : 'مفتوح';
  const bitrateText = vc ? `${Math.round((vc.bitrate || 64000) / 1000)} kbps` : `${Math.round((tv.defaultBitrate || 64000) / 1000)} kbps`;

  const embed = new EmbedBuilder()
    .setTitle(tv.panelTitle?.trim() || 'التحكم بالروم الصوتي')
    .setDescription(
      `${tv.panelDescription?.trim() || 'تحكم برومك من القائمة تحت'}\n\nالمالك الحالي: <@${record.ownerId}>`
    )
    .setColor(colorNum)
    .addFields(
      { name: 'الحد', value: limitText, inline: true },
      { name: 'الجودة', value: bitrateText, inline: true },
      { name: 'روم الانتظار', value: record.waitingChannelId ? `<#${record.waitingChannelId}>` : 'بدون', inline: true }
    );

  const botKey = vc?.client?.user?.id || discordClient?.user?.id || 'main';
  const emojiMap = tempVoiceAppEmojisByBot.get(botKey);

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId(`zyro_tv_select:${record.channelId}`)
    .setPlaceholder('اختر التعديل المناسب للروم...')
    .addOptions(
      ...TEMP_VOICE_MENU_OPTIONS.map((opt) => {
        const builder = new StringSelectMenuOptionBuilder().setLabel(opt.label).setValue(opt.value);
        const appEmoji = emojiMap?.get(opt.value);
        if (appEmoji) {
          builder.setEmoji({ id: appEmoji.id, name: appEmoji.name });
        } else {
          builder.setEmoji(opt.fallbackEmoji);
        }
        return builder;
      })
    );

  const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu);
  return { embeds: [embed], components: [selectRow] };
}

async function syncColorRolesForGuild(guild: Guild, cfg: GuildConfig): Promise<{ createdCount: number; updatedCount: number }> {
  const colorsCfg = cfg.colors;
  if (!colorsCfg || !Array.isArray(colorsCfg.items)) return { createdCount: 0, updatedCount: 0 };
  const prefix = (colorsCfg.rolePrefix ?? 'Color ').slice(0, 24);
  let createdCount = 0;
  let updatedCount = 0;

  await guild.roles.fetch().catch(() => undefined);
  const nextItems: ColorRoleOption[] = [];

  for (const item of colorsCfg.items.slice(0, 25)) {
    const cleanHex = /^#[0-9A-Fa-f]{6}$/.test(item.hex || '') ? item.hex.toUpperCase() : '#7C3AED';
    const colorInt = parseInt(cleanHex.slice(1), 16) || 0x7c3aed;
    const roleName = `${prefix}${item.label?.trim() || item.number}`.slice(0, 90);

    let role = item.roleId && isValidSnowflake(item.roleId)
      ? guild.roles.cache.get(item.roleId) || (await guild.roles.fetch(item.roleId).catch(() => null))
      : null;

    if (!role) {
      role =
        guild.roles.cache.find((r) => !r.managed && r.name.toLowerCase() === roleName.toLowerCase()) ||
        null;
    }

    if (role) {
      const currentHex = `#${role.color.toString(16).padStart(6, '0').toUpperCase()}`;
      if (currentHex !== cleanHex || role.name !== roleName) {
        await role.edit({ name: roleName, color: colorInt, reason: 'Zyro Color Roles Sync' }).catch(() => undefined);
        updatedCount += 1;
      }
    } else {
      role = await guild.roles
        .create({
          name: roleName,
          color: colorInt,
          permissions: [],
          reason: 'Zyro Color Roles Auto-Create',
        })
        .catch(() => null);
      if (role) createdCount += 1;
    }

    nextItems.push({
      ...item,
      hex: cleanHex,
      roleId: role ? role.id : item.roleId || '',
    });
  }

  cfg.colors = {
    ...colorsCfg,
    items: nextItems,
  };
  guildConfigs.set(guild.id, cfg);
  persistConfigs();
  return { createdCount, updatedCount };
}

async function generateColorPaletteImageBuffer(items: ColorRoleOption[], title?: string): Promise<Buffer> {
  const list = items.slice(0, 25);
  const cols = list.length <= 4 ? Math.max(1, list.length) : list.length <= 12 ? 4 : 5;
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const cellW = 190;
  const cellH = 128;
  const padX = 36;
  const padTop = title?.trim() ? 86 : 36;
  const padBottom = 32;
  const width = padX * 2 + cols * cellW;
  const height = padTop + rows * cellH + padBottom;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0D0B18');
  grad.addColorStop(0.5, '#17102B');
  grad.addColorStop(1, '#090711');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (title?.trim()) {
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 28px "Noto Sans Arabic", "Noto Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.trim().slice(0, 48), width / 2, 44);
  }

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * cellW + 10;
    const y = padTop + row * cellH + 8;
    const w = cellW - 20;
    const h = cellH - 18;
    const r = 16;

    // Card background
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.strokeStyle = 'rgba(167,139,250,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();

    // Color swatch bar
    const swatchHex = /^#[0-9A-Fa-f]{6}$/.test(item.hex || '') ? item.hex : '#7C3AED';
    ctx.fillStyle = swatchHex;
    ctx.beginPath();
    ctx.roundRect(x + 12, y + 12, w - 24, 52, 10);
    ctx.fill();

    // Number badge inside swatch
    ctx.fillStyle = 'rgba(8,7,15,0.75)';
    ctx.beginPath();
    ctx.arc(x + 34, y + 38, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(item.number || i + 1).slice(0, 4), x + 34, y + 39);

    // Label
    ctx.fillStyle = '#F1F5F9';
    ctx.font = 'bold 16px "Noto Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((item.label || `Color ${item.number}`).slice(0, 16), x + w / 2, y + 86);
    ctx.restore();
  }

  return canvas.toBuffer('image/png');
}

async function assignColorRoleToMember(
  guild: Guild,
  member: GuildMember,
  cfg: GuildConfig,
  selectedValue: string
): Promise<string> {
  const colorsCfg = cfg.colors;
  if (!colorsCfg) return 'نظام الألوان غير مفعل';

  const colorRoleIds = (colorsCfg.items || []).map((i) => i.roleId).filter((id): id is string => Boolean(id));
  const currentOwned = colorRoleIds.filter((rid) => member.roles.cache.has(rid));

  if (selectedValue === 'remove_color') {
    if (currentOwned.length > 0) {
      await member.roles.remove(currentOwned, 'Zyro Color Role Removed').catch(() => undefined);
      return 'تمت إزالة لونك';
    }
    return 'ما عليك رتبة لون أصلاً';
  }

  const targetItem = (colorsCfg.items || []).find(
    (item) => item.id === selectedValue || item.number === selectedValue
  );
  if (!targetItem) return 'هذا اللون غير موجود';

  if (!targetItem.roleId || !guild.roles.cache.has(targetItem.roleId)) {
    await syncColorRolesForGuild(guild, cfg);
  }
  const refreshedItem = cfg.colors?.items.find((i) => i.id === targetItem.id);
  const roleId = refreshedItem?.roleId || targetItem.roleId;
  if (!roleId) return 'ما قدرت أسوي رتبة اللون، تأكد من صلاحية البوت';

  const toRemove = currentOwned.filter((rid) => rid !== roleId);
  if (toRemove.length > 0) {
    await member.roles.remove(toRemove, 'Zyro Color Swap').catch(() => undefined);
  }
  await member.roles.add(roleId, 'Zyro Color Role Selected');
  return `تم إعطاؤك اللون <@&${roleId}>`;
}

function applyBotPresence(client: Client | null, rawPresence?: BotPresenceConfig | null): void {
  if (!client || !client.isReady() || !client.user) return;
  const presence = normalizeBotPresence(rawPresence);
  const status = presence.status as PresenceStatusData;
  const text = presence.storyText.trim();

  let activities: Array<{ name: string; type: ActivityType; state?: string; url?: string }> = [];
  if (presence.activityType !== 'none' && (text || presence.activityType === 'custom')) {
    switch (presence.activityType) {
      case 'custom': {
        if (text) {
          activities = [{ name: text, type: ActivityType.Custom, state: text }];
        }
        break;
      }
      case 'playing': {
        activities = [{ name: text, type: ActivityType.Playing }];
        break;
      }
      case 'streaming': {
        const validStreamUrl =
          presence.streamUrl && /^https:\/\/(www\.)?(twitch\.tv|youtube\.com)\//i.test(presence.streamUrl)
            ? presence.streamUrl
            : 'https://twitch.tv/zyro';
        activities = [{ name: text, type: ActivityType.Streaming, url: validStreamUrl }];
        break;
      }
      case 'listening': {
        activities = [{ name: text, type: ActivityType.Listening }];
        break;
      }
      case 'watching': {
        activities = [{ name: text, type: ActivityType.Watching }];
        break;
      }
      case 'competing': {
        activities = [{ name: text, type: ActivityType.Competing }];
        break;
      }
    }
  }

  try {
    client.user.setPresence({ status, activities });
  } catch (err) {
    console.warn('setPresence warning:', err instanceof Error ? err.message : err);
  }
}

async function updateBotIdentity(
  client: Client | null,
  opts: { username?: string; avatarUrl?: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!client || !client.isReady() || !client.user) {
    return { ok: true };
  }
  try {
    if (opts.username && opts.username.trim() && opts.username.trim() !== client.user.username) {
      await client.user.setUsername(opts.username.trim().slice(0, 32));
    }
    if (typeof opts.avatarUrl === 'string' && opts.avatarUrl.trim()) {
      const trimmed = opts.avatarUrl.trim();
      const localPath = resolveLocalBannerPath(trimmed);
      if (localPath) {
        const buf = fs.readFileSync(localPath);
        await client.user.setAvatar(buf);
      } else if (/^https:\/\//i.test(trimmed)) {
        await client.user.setAvatar(trimmed);
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'تعذر تحديث اسم أو صورة البوت (ديسكورد يحد من تكرار التغيير).',
    };
  }
}

function createZyroDiscordClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildVoiceStates,
    ],
  });
}

function attachZyroBotHandlers(
  client: Client,
  options: {
    isMainBot: boolean;
    botRecordId?: string;
    getPresence: () => BotPresenceConfig;
  }
): void {
  const shouldSkipForMainBot = (guildId: string): boolean => {
    return options.isMainBot && isGuildHandledByCustomBot(guildId);
  };

  const botLabel = options.isMainBot ? 'Main Zyro Bot' : `Custom Bot (${options.botRecordId})`;
  client.on(Events.Error, (err) => {
    console.error(`[${botLabel}] Discord client error:`, err);
    if (options.isMainBot) {
      mainBotLastError = err.message || mainBotLastError;
    }
  });
  client.on(Events.ShardError, (err) => {
    console.error(`[${botLabel}] Discord shard error:`, err);
  });

  client.once(Events.ClientReady, async (readyClient) => {
    const label = options.isMainBot ? 'Main Zyro Bot' : `Custom Bot (${options.botRecordId})`;
    console.log(`${label} online as ${readyClient.user.tag}`);

    if (options.isMainBot) {
      mainBotLastError = '';
    } else if (options.botRecordId) {
      const rec = customBotRecords.get(options.botRecordId);
      if (rec) {
        rec.botId = readyClient.user.id;
        rec.botTag = readyClient.user.tag;
        rec.avatarUrl = readyClient.user.displayAvatarURL({ extension: 'png', size: 256 });
        rec.guildIds = Array.from(readyClient.guilds.cache.keys());
        rec.lastError = '';
        rec.updatedAt = new Date().toISOString();
        customBotRecords.set(rec.id, rec);
        persistCustomBots();
      }
    }

    applyBotPresence(readyClient, options.getPresence());
    await ensureTempVoiceAppEmojis(readyClient).catch(() => undefined);
    await ensureTicketControlAppEmojis(readyClient).catch(() => undefined);

    for (const [id, g] of readyClient.guilds.cache.entries()) {
      getOrCreateGuildConfig(id, g.name);
      captureGuildSnapshots(g);
      if (!banEvasionRecords.has(id)) {
        void g.bans
          .fetch({ limit: 200 })
          .then((bans) => {
            for (const b of bans.values()) {
              recordBanEvasionFingerprint(id, b.user);
            }
          })
          .catch(() => undefined);
      }
      await syncGuildSlashCommands(id, readyClient);
    }
    if (options.isMainBot) {
      await sweepExpiredMemberships().catch(() => undefined);
    }
  });

  client.on(Events.GuildCreate, async (guild) => {
    if (!options.isMainBot && options.botRecordId) {
      const rec = customBotRecords.get(options.botRecordId);
      if (rec) {
        if (!rec.guildIds.includes(guild.id)) rec.guildIds.push(guild.id);
        rec.updatedAt = new Date().toISOString();
        customBotRecords.set(rec.id, rec);
        persistCustomBots();
      }
    }
    getOrCreateGuildConfig(guild.id, guild.name);
    captureGuildSnapshots(guild);
    await syncGuildSlashCommands(guild.id, client).catch(() => undefined);
  });

  // --- Anti-Nuke & Snapshot Listeners ---
  client.on(Events.ChannelCreate, (channel) => {
    if (!('guild' in channel) || !channel.guild || shouldSkipForMainBot(channel.guild.id)) return;
    captureGuildSnapshots(channel.guild);
  });

  client.on(Events.ChannelUpdate, (_oldCh, newCh) => {
    if (!('guild' in newCh) || !newCh.guild || shouldSkipForMainBot(newCh.guild.id)) return;
    captureGuildSnapshots(newCh.guild);
  });

  client.on(Events.ChannelDelete, async (channel) => {
    if (!('guild' in channel) || !channel.guild || shouldSkipForMainBot(channel.guild.id)) return;
    const cfg = getOrCreateGuildConfig(channel.guild.id, channel.guild.name);
    const snap = guildChannelSnapshots.get(channel.guild.id)?.get(channel.id);
    const chName = 'name' in channel && channel.name ? channel.name : channel.id;
    await handleAntiNukeEvent({
      guild: channel.guild,
      cfg,
      auditType: AuditLogEvent.ChannelDelete,
      targetId: channel.id,
      actionSummary: `حذف روم #${chName}`,
      restoreFn: snap ? () => restoreChannelFromSnapshot(channel.guild, snap) : undefined,
    }).catch(() => undefined);
    captureGuildSnapshots(channel.guild);
  });

  client.on(Events.GuildRoleCreate, (role) => {
    if (shouldSkipForMainBot(role.guild.id)) return;
    captureGuildSnapshots(role.guild);
  });

  client.on(Events.GuildRoleUpdate, (_oldRole, newRole) => {
    if (shouldSkipForMainBot(newRole.guild.id)) return;
    captureGuildSnapshots(newRole.guild);
  });

  client.on(Events.GuildRoleDelete, async (role) => {
    if (shouldSkipForMainBot(role.guild.id)) return;
    const cfg = getOrCreateGuildConfig(role.guild.id, role.guild.name);
    const snap = guildRoleSnapshots.get(role.guild.id)?.get(role.id);
    await handleAntiNukeEvent({
      guild: role.guild,
      cfg,
      auditType: AuditLogEvent.RoleDelete,
      targetId: role.id,
      actionSummary: `حذف رتبة @${role.name}`,
      restoreFn: snap ? () => restoreRoleFromSnapshot(role.guild, snap) : undefined,
    }).catch(() => undefined);
    captureGuildSnapshots(role.guild);
  });

  client.on(Events.GuildBanAdd, async (ban) => {
    if (shouldSkipForMainBot(ban.guild.id)) return;
    recordBanEvasionFingerprint(ban.guild.id, ban.user);
    const cfg = getOrCreateGuildConfig(ban.guild.id, ban.guild.name);
    await handleAntiNukeEvent({
      guild: ban.guild,
      cfg,
      auditType: AuditLogEvent.MemberBanAdd,
      targetId: ban.user.id,
      actionSummary: `حظر العضو ${ban.user.username}`,
    }).catch(() => undefined);
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    if (shouldSkipForMainBot(member.guild.id)) return;
    const joinKey = `${member.guild.id}:${member.id}`;
    const now = Date.now();
    const lastJoin = recentWelcomeJoins.get(joinKey) || 0;
    if (now - lastJoin < 5000) return;
    recentWelcomeJoins.set(joinKey, now);

    const cfg = getOrCreateGuildConfig(member.guild.id, member.guild.name);

    // Extreme Auto-Protection: Anti-Ban-Evasion & Anti-Alt Accounts
    if (cfg.antiBanEvasionEnabled && !member.user.bot && member.id !== member.guild.ownerId) {
      const minAgeDays = Math.max(0, Number(cfg.altAccountMinAgeDays ?? 0) || 0);
      const accountAgeDays = (now - member.user.createdTimestamp) / (86400 * 1000);
      const isAltTooYoung = minAgeDays > 0 && accountAgeDays < minAgeDays;
      const evasionMatch = findBanEvasionMatch(member.guild.id, member.user);

      if (evasionMatch || isAltTooYoung) {
        const reason = evasionMatch
          ? `حماية تلقائية: اشتباه التفاف على حظر سابق (${evasionMatch.username || evasionMatch.userId})`
          : `حماية تلقائية: عمر الحساب (${Math.floor(accountAgeDays)} يوم) أقل من الحد (${minAgeDays} يوم)`;
        const useBan = cfg.banEvasionAction === 'ban';
        if (useBan) {
          await member.ban({ reason }).catch(async () => {
            if (member.kickable) await member.kick(reason).catch(() => undefined);
          });
        } else if (member.kickable) {
          await member.kick(reason).catch(() => undefined);
        }

        const details = `${useBan ? 'حظر' : 'طرد'} ${member.user.username} تلقائياً — ${reason}`;
        broadcastEvent({
          id: `evt_${Date.now()}`,
          guildId: member.guild.id,
          eventType: 'BAN_EVASION_BLOCKED',
          actor: member.user.username,
          details,
          severity: 'warning',
          createdAt: new Date().toISOString(),
        });
        if (cfg.logChannelId) {
          const logCh = await member.guild.channels.fetch(cfg.logChannelId).catch(() => null);
          if (logCh && logCh.isTextBased()) {
            await logCh.send(`🛡️ **حماية تلقائية:** ${details}`).catch(() => undefined);
          }
        }
        await dispatchWebhookAlert(cfg.webhookAlertUrl, '🛡️ منع حساب مريب / التفاف على الحظر', details, 'warning');
        return;
      }
    }

    if (cfg.welcomeEnabled && cfg.welcomeChannelId) {
      const msgText = (cfg.welcomeMessage || '')
        .replace(/\{user\}/g, `<@${member.id}>`)
        .replace(/\{server\}/g, member.guild.name)
        .replace(/\{count\}/g, String(member.guild.memberCount));
      const ch =
        member.guild.channels.cache.get(cfg.welcomeChannelId) ||
        (await member.guild.channels.fetch(cfg.welcomeChannelId).catch(() => null));
      if (ch && ch.isTextBased()) {
        const files: AttachmentBuilder[] = [];
        if (cfg.welcomeCard?.enabled) {
          try {
            const buf = await renderWelcomeCardBuffer(cfg.welcomeCard, {
              username: member.user.username,
              displayName: member.displayName || member.user.globalName || member.user.username,
              avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
              serverName: member.guild.name,
              memberCount: member.guild.memberCount,
            });
            files.push(new AttachmentBuilder(buf, { name: 'welcome.png' }));
          } catch (err) {
            console.warn('Welcome card render skipped:', err instanceof Error ? err.message : err);
          }
        }

        if (cfg.welcomeUseEmbed) {
          const embed = new EmbedBuilder().setColor(0x7c3aed);
          if (msgText.trim()) embed.setDescription(msgText.trim());
          if (files.length > 0) embed.setImage('attachment://welcome.png');
          if (msgText.trim() || files.length > 0) {
            await ch.send({ embeds: [embed], files }).catch(() => undefined);
          }
        } else {
          if (msgText.trim() || files.length > 0) {
            await ch.send({ content: msgText.trim() || undefined, files }).catch(() => undefined);
          }
        }
      }
    }

    await applyAutoRolesOnMember(member, cfg);

    broadcastEvent({
      id: `evt_${Date.now()}`,
      guildId: member.guild.id,
      eventType: 'MEMBER_JOIN',
      actor: member.user.username,
      details: `دخل ${member.user.username} السيرفر`,
      severity: 'info',
      channel: cfg.welcomeChannelId || undefined,
      createdAt: new Date().toISOString(),
    });
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    if (shouldSkipForMainBot(member.guild.id)) return;
    const cfg = getOrCreateGuildConfig(member.guild.id, member.guild.name);
    if (!member.user.bot && cfg.autoRole?.restoreOnRejoin) {
      const roleIds = member.roles.cache
        .filter((r) => r.id !== member.guild.id && !r.managed)
        .map((r) => r.id);
      if (roleIds.length > 0) {
        memberSavedRoles.set(`${member.guild.id}:${member.id}`, roleIds);
        persistMemberRoles();
      }
    }
    if (!cfg.leaveEnabled || !cfg.leaveChannelId) return;
    const msgText = (cfg.leaveMessage || '')
      .replace(/\{user\}/g, member.user.username)
      .replace(/\{server\}/g, member.guild.name)
      .replace(/\{count\}/g, String(member.guild.memberCount));
    const ch =
      member.guild.channels.cache.get(cfg.leaveChannelId) ||
      (await member.guild.channels.fetch(cfg.leaveChannelId).catch(() => null));
    if (ch && ch.isTextBased() && msgText.trim()) {
      await ch.send(msgText).catch(() => undefined);
    }
  });

  // --- Temporary Voice Channels (Join to Create + Auto Delete) ---
  client.on(Events.VoiceStateUpdate, async (oldState: VoiceState, newState: VoiceState) => {
    const guild = newState.guild || oldState.guild;
    if (!guild || shouldSkipForMainBot(guild.id)) return;
    const cfg = getOrCreateGuildConfig(guild.id, guild.name);
    const tv = cfg.tempVoice;

    // 1. Check leaving an existing temp voice channel -> schedule delete if empty
    if (oldState.channelId && oldState.channelId !== newState.channelId) {
      const leavingRecord = tempVoiceRecords.get(oldState.channelId);
      if (leavingRecord) {
        const leftCh =
          guild.channels.cache.get(oldState.channelId) ||
          (await guild.channels.fetch(oldState.channelId).catch(() => null));
        if (leftCh && leftCh.isVoiceBased()) {
          const humansLeft = leftCh.members.filter((m) => !m.user.bot).size;
          if (humansLeft === 0) {
            const existingTimer = tempVoiceDeleteTimers.get(oldState.channelId);
            if (existingTimer) clearTimeout(existingTimer);
            const delayMs = Math.min(60, Math.max(0, Number(tv?.deleteDelaySeconds ?? 2))) * 1000;
            const timer = setTimeout(async () => {
              tempVoiceDeleteTimers.delete(oldState.channelId!);
              const verifyCh = await guild.channels.fetch(oldState.channelId!).catch(() => null);
              if (!verifyCh || !verifyCh.isVoiceBased()) {
                tempVoiceRecords.delete(oldState.channelId!);
                persistTempVoices();
                return;
              }
              if (verifyCh.members.filter((m) => !m.user.bot).size > 0) return;
              if (leavingRecord.waitingChannelId) {
                const wCh = await guild.channels.fetch(leavingRecord.waitingChannelId).catch(() => null);
                if (wCh) await wCh.delete('Zyro Temp Voice empty cleanup').catch(() => undefined);
              }
              await verifyCh.delete('Zyro Temp Voice empty cleanup').catch(() => undefined);
              tempVoiceRecords.delete(oldState.channelId!);
              persistTempVoices();
            }, delayMs);
            tempVoiceDeleteTimers.set(oldState.channelId, timer);
          }
        }
      }
    }

    // Cancel pending delete if someone joins back in
    if (newState.channelId && tempVoiceDeleteTimers.has(newState.channelId)) {
      const pending = tempVoiceDeleteTimers.get(newState.channelId);
      if (pending) clearTimeout(pending);
      tempVoiceDeleteTimers.delete(newState.channelId);
    }

    // 2. Check joining the Creator Voice Channel
    if (!tv?.enabled || !newState.channelId || !newState.member || newState.member.user.bot) return;
    if (oldState.channelId === newState.channelId) return;

    const joinedCh = newState.channel;
    const creatorNameTarget = (tv.creatorChannelName || 'create voice').trim().toLowerCase();
    const matchesById = Boolean(tv.creatorChannelId && newState.channelId === tv.creatorChannelId);
    const matchesByName = Boolean(
      joinedCh?.name && creatorNameTarget && joinedCh.name.trim().toLowerCase() === creatorNameTarget
    );

    if (!matchesById && !matchesByName) return;

    try {
      const existingCount = Array.from(tempVoiceRecords.values()).filter((r) => r.guildId === guild.id).length;
      const roomName = formatTempVoiceName(tv.roomNameTemplate, newState.member, existingCount + 1);
      const maxGuildBitrate = guild.maximumBitrate || 96000;
      const bitrate = Math.min(maxGuildBitrate, Math.max(8000, Number(tv.defaultBitrate || 64000)));
      const parentId =
        tv.categoryId && isValidSnowflake(tv.categoryId)
          ? tv.categoryId
          : joinedCh?.parentId || undefined;

      const overwrites: Array<{ id: string; allow?: bigint[]; deny?: bigint[] }> = [];
      if (tv.defaultPrivate) {
        overwrites.push({
          id: guild.id,
          deny: [PermissionFlagsBits.Connect],
        });
      }
      if (guild.members.me) {
        overwrites.push({
          id: guild.members.me.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.MoveMembers,
            PermissionFlagsBits.SendMessages,
          ],
        });
      }
      overwrites.push({
        id: newState.member.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.MoveMembers,
          PermissionFlagsBits.MuteMembers,
          PermissionFlagsBits.DeafenMembers,
          PermissionFlagsBits.SendMessages,
        ],
      });

      const createdVc = await guild.channels.create({
        name: roomName,
        type: ChannelType.GuildVoice,
        parent: parentId,
        userLimit: Math.min(99, Math.max(0, Number(tv.defaultUserLimit || 0))),
        bitrate,
        permissionOverwrites: overwrites,
        reason: `Zyro Temp Voice for ${newState.member.user.username}`,
      });

      const record: TempVoiceRecord = {
        channelId: createdVc.id,
        guildId: guild.id,
        ownerId: newState.member.id,
        createdAt: new Date().toISOString(),
      };
      tempVoiceRecords.set(createdVc.id, record);
      persistTempVoices();

      await newState.setChannel(createdVc).catch(() => undefined);

      if (tv.sendControlPanel !== false) {
        await ensureTempVoiceAppEmojis(client).catch(() => undefined);
        const panelPayload = buildTempVoicePanelPayload(cfg, record, createdVc);
        const sentMsg = await createdVc
          .send({
            content: `<@${newState.member.id}> رومك جاهز، تحكم فيه من تحت:`,
            ...panelPayload,
          })
          .catch(() => null);
        if (sentMsg) {
          record.controlMessageId = sentMsg.id;
          tempVoiceRecords.set(createdVc.id, record);
          persistTempVoices();
        }
        if (tv.controlChannelId && isValidSnowflake(tv.controlChannelId)) {
          const ctrlCh = await guild.channels.fetch(tv.controlChannelId).catch(() => null);
          if (ctrlCh && ctrlCh.isTextBased()) {
            await ctrlCh
              .send({
                content: `<@${newState.member.id}> تم إنشاء <#${createdVc.id}>`,
                ...panelPayload,
              })
              .catch(() => undefined);
          }
        }
      }

      broadcastEvent({
        id: `evt_${Date.now()}`,
        guildId: guild.id,
        eventType: 'TEMP_VOICE_CREATED',
        actor: newState.member.user.username,
        target: createdVc.name,
        details: `أنشأ ${newState.member.user.username} روم صوتي مؤقت (${createdVc.name})`,
        severity: 'info',
        channel: createdVc.name,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Temp voice creation error:', err);
    }
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    const nowIntMs = Date.now();
    const seenIntAt = processedInteractionIds.get(interaction.id);
    if (seenIntAt && nowIntMs - seenIntAt < 60_000) return;
    processedInteractionIds.set(interaction.id, nowIntMs);
    if (processedInteractionIds.size > 5000) {
      for (const [iid, ts] of processedInteractionIds.entries()) {
        if (nowIntMs - ts > 60_000) processedInteractionIds.delete(iid);
      }
    }

    if (!interaction.guild || shouldSkipForMainBot(interaction.guild.id)) return;
    const cfg = getOrCreateGuildConfig(interaction.guild.id, interaction.guild.name);

    try {
      // 1. Slash Commands (/)
      if (interaction.isChatInputCommand()) {
        const slashName = interaction.commandName.toLowerCase();

        // Discord-Only Credit Admin Slash Commands (ephemeral check before deferring)
        if (['credits-add', 'credits-remove', 'credits-reset', 'credits-reset-all'].includes(slashName)) {
          const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
          if (!hasCreditsAdminAccess(actor, cfg)) {
            await interaction.reply({
              content: '❌ هذا الأمر متاح فقط للإدارة أو الرتب المصرح لها بتعديل الأرصدة.',
              flags: MessageFlags.Ephemeral,
            });
            return;
          }
        await interaction.deferReply();
        const cur = cfg.credits?.currencyName || 'كوينز';

        if (slashName === 'credits-reset-all') {
          let affected = 0;
          const nowIso = new Date().toISOString();
          for (const [k, rec] of memberEconomy.entries()) {
            if (rec.guildId === interaction.guild.id && rec.credits > 0) {
              rec.credits = 0;
              rec.updatedAt = nowIso;
              memberEconomy.set(k, rec);
              affected += 1;
            }
          }
          persistMemberEconomy();
          recordCreditTransaction({
            guildId: interaction.guild.id,
            type: 'reset_all',
            actorId: interaction.user.id,
            actorName: actor?.displayName || interaction.user.username,
            targetId: 'all',
            targetName: `جميع الأعضاء (${affected})`,
            amount: 0,
            reason: 'تصفير شامل من الديسكورد',
          });
          await sendCreditsAuditDiscordLog(
            interaction.guild,
            cfg,
            `🧹 قام الإداري <@${interaction.user.id}> بتصفير أرصدة جميع أعضاء السيرفر (${affected} عضو).`
          );
          await interaction.editReply({ content: `🧹 تم تصفير أرصدة **${affected}** عضو في السيرفر.` });
          return;
        }

        const targetUser = interaction.options.getUser('member');
        if (!targetUser || targetUser.bot) {
          await interaction.editReply({ content: 'حدد عضواً حقيقياً في السيرفر.' });
          return;
        }
        const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        const rec = getOrCreateMemberEconomy(interaction.guild.id, {
          id: targetUser.id,
          username: targetUser.username,
          globalName: targetMember?.displayName || targetUser.globalName || targetUser.username,
          avatarUrl: targetUser.displayAvatarURL({ extension: 'png', size: 256 }),
        });
        const amountOpt = Math.max(0, Math.floor(interaction.options.getInteger('amount') || 0));
        const reasonOpt = (interaction.options.getString('reason') || '').trim().slice(0, 120);

        if (slashName === 'credits-add') {
          rec.credits += amountOpt;
        } else if (slashName === 'credits-remove') {
          rec.credits = Math.max(0, rec.credits - amountOpt);
        } else {
          rec.credits = 0;
        }
        rec.updatedAt = new Date().toISOString();
        memberEconomy.set(economyKey(interaction.guild.id, targetUser.id), rec);
        persistMemberEconomy();

        const txType =
          slashName === 'credits-add' ? 'admin_add' : slashName === 'credits-remove' ? 'admin_remove' : 'reset_member';
        recordCreditTransaction({
          guildId: interaction.guild.id,
          type: txType,
          actorId: interaction.user.id,
          actorName: actor?.displayName || interaction.user.username,
          targetId: targetUser.id,
          targetName: rec.globalName,
          amount: slashName === 'credits-reset' ? 0 : amountOpt,
          reason: reasonOpt || undefined,
        });

        const msgText =
          slashName === 'credits-add'
            ? `✅ تم إضافة **+${amountOpt.toLocaleString('en-US')} ${cur}** لـ <@${targetUser.id}> · رصيده الحالي: **${rec.credits.toLocaleString('en-US')} ${cur}**`
            : slashName === 'credits-remove'
              ? `✅ تم خصم **-${amountOpt.toLocaleString('en-US')} ${cur}** من <@${targetUser.id}> · رصيده الحالي: **${rec.credits.toLocaleString('en-US')} ${cur}**`
              : `🧹 تم تصفير رصيد <@${targetUser.id}> بالكامل.`;

        await sendCreditsAuditDiscordLog(
          interaction.guild,
          cfg,
          `🪙 قام الإداري <@${interaction.user.id}>: ${msgText}${reasonOpt ? ` · السبب: ${reasonOpt}` : ''}`
        );
        broadcastEvent({
          id: `evt_${Date.now()}`,
          guildId: interaction.guild.id,
          eventType: 'CREDITS_UPDATED',
          actor: interaction.user.username,
          target: targetUser.username,
          details: msgText.replace(/\*\*/g, ''),
          severity: slashName === 'credits-reset' ? 'warning' : 'info',
          createdAt: new Date().toISOString(),
        });
        await interaction.editReply({ content: msgText });
        return;
      }

      const custom = (cfg.customCommands || []).find(
        (c) => c.enabled && normalizeSlashName(c.name) === slashName
      );

      await interaction.deferReply();
      const replyFn = async (payload: string | { embeds?: EmbedBuilder[]; content?: string }) => {
        if (typeof payload === 'string') {
          await interaction.editReply({ content: payload });
        } else {
          await interaction.editReply(payload);
        }
      };

      const targetUser = interaction.options.getUser('member');
      const targetMember = targetUser
        ? await interaction.guild.members.fetch(targetUser.id).catch(() => null)
        : null;

      try {
        if (custom) {
          const argsText = interaction.options.getString('input') || '';
          const nameArg = interaction.options.getString('name') || '';
          await executeCustomCommand({
            custom,
            cfg,
            guild: interaction.guild,
            channel: interaction.channel!,
            member: (interaction.member as GuildMember) || null,
            author: interaction.user,
            targetMember,
            argsText,
            nameArg,
            canAwaitPrompt: false,
            replyFn,
          });
          return;
        }

        const matchedSys = (cfg.enabledCommands || []).find((sysName) => {
          const ov = cfg.commandOverrides?.[sysName];
          const trigger = ov?.customName?.trim() ? ov.customName.trim() : sysName;
          return normalizeSlashName(trigger) === slashName || sysName === slashName;
        });

        if (matchedSys) {
          const minutesOpt = interaction.options.getInteger('minutes');
          const amountOpt = interaction.options.getInteger('amount');
          const reasonOpt = interaction.options.getString('reason');
          const roleOpt = interaction.options.getRole('role');
          const strOpt =
            interaction.options.getString('name') ||
            interaction.options.getString('section') ||
            undefined;

          const fakeArgs: string[] = [];
          if (matchedSys === 'clear' && amountOpt) fakeArgs.push(String(amountOpt));
          if (matchedSys === 'mute') {
            fakeArgs.push('target');
            if (minutesOpt) fakeArgs.push(String(minutesOpt));
          }
          if (reasonOpt) {
            while (fakeArgs.length < 1) fakeArgs.push('target');
            fakeArgs.push(reasonOpt);
          }
          await executeSystemCommand({
            cmdName: matchedSys,
            cfg,
            guild: interaction.guild,
            channel: interaction.channel!,
            member: (interaction.member as GuildMember) || null,
            author: interaction.user,
            targetMember,
            targetRoleId: roleOpt?.id,
            stringArg: strOpt,
            args: fakeArgs,
            replyFn,
          });
          return;
        }

        if (slashName === 'balance') {
          const subjectMember = targetMember || (interaction.member as GuildMember | null);
          const subjectUser = targetUser || interaction.user;
          const rec = getOrCreateMemberEconomy(interaction.guild.id, {
            id: subjectUser.id,
            username: subjectUser.username,
            globalName: subjectMember?.displayName || subjectUser.globalName || subjectUser.username,
            avatarUrl: subjectUser.displayAvatarURL({ extension: 'png', size: 256 }),
          });
          const png = await renderMemberStatsCard({
            guild: interaction.guild,
            cfg,
            rec,
            avatarUrl: subjectUser.displayAvatarURL({ extension: 'png', size: 256 }),
          });
          const file = new AttachmentBuilder(png, { name: 'zyro-profile.png' });
          await interaction.editReply({ files: [file] });
          return;
        }

        if (slashName === 'transfer') {
          if (!cfg.credits?.enabled || !cfg.credits.transferEnabled) {
            await interaction.editReply({ content: 'نظام التحويل معطّل حالياً في هذا السيرفر.' });
            return;
          }
          const amountOpt = interaction.options.getInteger('amount') || 0;
          if (!targetUser) {
            await interaction.editReply({ content: 'حدد العضو المستلم أولاً.' });
            return;
          }
          const result = await executeMemberCreditTransfer({
            guild: interaction.guild,
            cfg,
            senderUser: interaction.user,
            senderDisplay: (interaction.member as GuildMember | null)?.displayName || interaction.user.globalName || interaction.user.username,
            recipientUser: targetUser,
            recipientDisplay: targetMember?.displayName || targetUser.globalName || targetUser.username,
            amount: amountOpt,
          });
          await interaction.editReply({ content: result.message });
          return;
        }

        if (slashName === 'leaderboard') {
          const lbType = interaction.options.getString('type') === 'credits' ? 'credits' : 'levels';
          const list = getGuildEconomyList(interaction.guild.id)
            .sort((a, b) => (lbType === 'credits' ? b.credits - a.credits : b.xp - a.xp))
            .slice(0, 10);
          const currency = cfg.credits?.currencyName || 'كوينز';
          const lines = list.map((item, idx) =>
            lbType === 'credits'
              ? `**#${idx + 1}** <@${item.userId}> — **${item.credits.toLocaleString('en-US')}** ${currency}`
              : `**#${idx + 1}** <@${item.userId}> — **Lv.${item.level}** (${item.xp.toLocaleString('en-US')} XP)`
          );
          const embed = new EmbedBuilder()
            .setColor(0x7c3aed)
            .setTitle(lbType === 'credits' ? `أغنى الأعضاء — ${interaction.guild.name}` : `المتصدرون في التفاعل — ${interaction.guild.name}`)
            .setDescription(lines.length > 0 ? lines.join('\n') : 'لا توجد بيانات مسجلة بعد.');
          await interaction.editReply({ embeds: [embed] });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'صار خطأ بسيط';
        await replyFn(`ما تنفذ الأمر: ${msg}`).catch(() => undefined);
      }
      return;
    }

    // 2. Ticket Dropdown Options (StringSelectMenu) - Panel Section Selection
    if (interaction.isStringSelectMenu() && interaction.customId === 'zyro_ticket_select') {
      const secId = interaction.values[0];
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const chId = await openTicketChannelForUser(interaction.guild, interaction.user, cfg, secId);
        const section = cfg.ticketSections?.find((s) => s.id === secId) || cfg.ticketSections?.[0];
        await interaction.editReply({ content: `تذكرتك هنا <#${chId}>` });
        broadcastEvent({
          id: `evt_${Date.now()}`,
          guildId: interaction.guild.id,
          eventType: 'TICKET_OPENED',
          actor: interaction.user.username,
          target: `#${section?.label || 'ticket'}`,
          details: `فتح ${interaction.user.username} تذكرة (${section?.label || 'الدعم'})`,
          severity: 'info',
          channel: `<#${chId}>`,
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error creating ticket';
        await interaction.editReply({ content: `ما انفتحت التذكرة: ${msg}` }).catch(() => undefined);
      }
      return;
    }

    // 2b. Inside-Ticket Edit Options Dropdown (StringSelectMenu)
    if (interaction.isStringSelectMenu() && interaction.customId === 'zyro_ticket_edit_select') {
      const action = interaction.values[0];
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      const ticket = interaction.channel ? ticketRecords.get(interaction.channel.id) : undefined;
      if (!actor || !interaction.channel) {
        await interaction.reply({ content: 'ما قدرت اتحقق من الصلاحية', flags: MessageFlags.Ephemeral });
        return;
      }

      if (ticket) {
        interaction.message
          .edit({ components: buildTicketControlRows(cfg, ticket, interaction.client.user?.id) })
          .catch(() => undefined);
      }

      if (action === 'close') {
        const isOpener = ticket && actor.id === ticket.openerId;
        if (!isOpener) {
          const perm = checkTicketPermission(actor, ticket, cfg, false);
          if (!perm.ok && !actor.permissions.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({ content: perm.error || 'ما عندك صلاحية تقفل التذكرة', flags: MessageFlags.Ephemeral });
            return;
          }
        }
        await interaction.deferReply();
        const msg = await performCloseTicket(interaction.guild, interaction.channel, actor, cfg);
        await interaction.editReply({ content: msg });
        return;
      }

      const perm = checkTicketPermission(actor, ticket, cfg, true);
      if (!perm.ok) {
        await interaction.reply({ content: perm.error || 'ما عندك صلاحية تعدل التذكرة', flags: MessageFlags.Ephemeral });
        return;
      }

      if (action === 'rename') {
        const modal = new ModalBuilder()
          .setCustomId('zyro_ticket_rename_modal')
          .setTitle('تغيير اسم التذكرة');
        const input = new TextInputBuilder()
          .setCustomId('new_ticket_name')
          .setLabel('الاسم الجديد')
          .setStyle(TextInputStyle.Short)
          .setMaxLength(50)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
        await interaction.showModal(modal);
        return;
      }

      if (action === 'transfer') {
        const userMenu = new UserSelectMenuBuilder()
          .setCustomId('zyro_ticket_transfer_select')
          .setPlaceholder('اختر الشخص...')
          .setMaxValues(1);
        await interaction.reply({
          content: 'اختر اللي بتحول له الاستلام:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(userMenu)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'add') {
        const userMenu = new UserSelectMenuBuilder()
          .setCustomId('zyro_ticket_add_select')
          .setPlaceholder('اختر العضو...')
          .setMaxValues(1);
        await interaction.reply({
          content: 'اختر اللي تبي تضيفه:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(userMenu)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'remove') {
        const userMenu = new UserSelectMenuBuilder()
          .setCustomId('zyro_ticket_remove_select')
          .setPlaceholder('اختر العضو...')
          .setMaxValues(1);
        await interaction.reply({
          content: 'اختر اللي تبي تشيله:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(userMenu)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      return;
    }

    // 3. Ticket User Select Menus (Transfer / Add / Remove User)
    if (interaction.isUserSelectMenu()) {
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      const targetUserId = interaction.values[0];
      if (!actor || !targetUserId || !interaction.channel) {
        await interaction.reply({ content: 'ما لقيت العضو', flags: MessageFlags.Ephemeral });
        return;
      }

      const ticket = ticketRecords.get(interaction.channel.id);
      const perm = checkTicketPermission(actor, ticket, cfg, true);
      if (!perm.ok) {
        await interaction.reply({ content: perm.error || 'ما عندك صلاحية تعدل التذكرة', flags: MessageFlags.Ephemeral });
        return;
      }

      if (
        interaction.customId === 'zyro_ticket_transfer_select' ||
        interaction.customId === 'zyro_ticket_add_select' ||
        interaction.customId === 'zyro_ticket_remove_select'
      ) {
        await interaction.deferReply();
        const targetMember = await interaction.guild.members.fetch(targetUserId).catch(() => null);
        if (!targetMember) {
          await interaction.editReply({ content: 'ما لقيت العضو بالسيرفر' });
          return;
        }
        if (interaction.customId === 'zyro_ticket_transfer_select') {
          const msg = await performTransferTicket(interaction.channel, actor, targetMember, cfg);
          await interaction.editReply({ content: msg });
          return;
        }
        if (interaction.customId === 'zyro_ticket_add_select') {
          const msg = await performAddOrRemoveUserTicket(interaction.channel, actor, targetMember, cfg, 'add');
          await interaction.editReply({ content: msg });
          return;
        }
        const msg = await performAddOrRemoveUserTicket(interaction.channel, actor, targetMember, cfg, 'remove');
        await interaction.editReply({ content: msg });
        return;
      }
    }

    // 4. Ticket Rename Modal
    if (interaction.isModalSubmit() && interaction.customId === 'zyro_ticket_rename_modal') {
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      const newName = interaction.fields.getTextInputValue('new_ticket_name');
      if (!actor || !interaction.channel) {
        await interaction.reply({ content: 'صار خطأ بسيط', flags: MessageFlags.Ephemeral });
        return;
      }
      const ticket = ticketRecords.get(interaction.channel.id);
      const perm = checkTicketPermission(actor, ticket, cfg, true);
      if (!perm.ok) {
        await interaction.reply({ content: perm.error || 'ما عندك صلاحية تعدل التذكرة', flags: MessageFlags.Ephemeral });
        return;
      }
      await interaction.deferReply();
      const msg = await performRenameTicket(interaction.channel, actor, cfg, newName);
      await interaction.editReply({ content: msg });
      return;
    }

    // 5. Ticket Buttons & Self-Role Buttons
    if (interaction.isButton()) {
      if (interaction.customId.startsWith('zyro_ticket:')) {
        const secId = interaction.customId.slice('zyro_ticket:'.length);
        const section = cfg.ticketSections?.find((s) => s.id === secId) || cfg.ticketSections?.[0];
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        try {
          const chId = await openTicketChannelForUser(interaction.guild, interaction.user, cfg, secId);
          await interaction.editReply({ content: `تذكرتك هنا <#${chId}>` });
          broadcastEvent({
            id: `evt_${Date.now()}`,
            guildId: interaction.guild.id,
            eventType: 'TICKET_OPENED',
            actor: interaction.user.username,
            target: `#${section?.label || 'ticket'}`,
            details: `فتح ${interaction.user.username} تذكرة (${section?.label || 'الدعم'})`,
            severity: 'info',
            channel: `<#${chId}>`,
            createdAt: new Date().toISOString(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Error creating ticket';
          await interaction.editReply({ content: `ما انفتحت التذكرة: ${msg}` }).catch(() => undefined);
        }
        return;
      } else if (interaction.customId === 'zyro_ticket_claim') {
        const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
        if (!actor || !interaction.channel) return;
        const ticket = ticketRecords.get(interaction.channel.id);
        if (!ticket) {
          await interaction.reply({ content: 'ذي القناة مو تذكرة', flags: MessageFlags.Ephemeral });
          return;
        }
        if (cfg.ticketClaimEnabled === false) {
          await interaction.reply({ content: 'الاستلام مقفل بالاعدادات', flags: MessageFlags.Ephemeral });
          return;
        }
        if (!canClaimTicket(actor, ticket, cfg)) {
          await interaction.reply({ content: 'ما عندك الرتبة المطلوبة لاستلام التذكرة', flags: MessageFlags.Ephemeral });
          return;
        }
        if (ticket.claimedById) {
          await interaction.reply({ content: `التذكرة مستلمة من <@${ticket.claimedById}>`, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.deferReply();
        const msg = await performClaimTicket(interaction.guild, interaction.channel, actor, cfg);
        await interaction.editReply({ content: msg });
        return;
      } else if (interaction.customId === 'zyro_ticket_transfer') {
        const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
        const ticket = interaction.channel ? ticketRecords.get(interaction.channel.id) : undefined;
        const perm = checkTicketPermission(actor, ticket, cfg, true);
        if (!perm.ok) {
          await interaction.reply({ content: perm.error || 'ما عندك صلاحية', flags: MessageFlags.Ephemeral });
          return;
        }
        const userMenu = new UserSelectMenuBuilder()
          .setCustomId('zyro_ticket_transfer_select')
          .setPlaceholder('اختر الشخص...')
          .setMaxValues(1);
        await interaction.reply({
          content: 'اختر اللي بتحول له الاستلام:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(userMenu)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else if (interaction.customId === 'zyro_ticket_add_btn') {
        const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
        const ticket = interaction.channel ? ticketRecords.get(interaction.channel.id) : undefined;
        const perm = checkTicketPermission(actor, ticket, cfg, true);
        if (!perm.ok) {
          await interaction.reply({ content: perm.error || 'ما عندك صلاحية', flags: MessageFlags.Ephemeral });
          return;
        }
        const userMenu = new UserSelectMenuBuilder()
          .setCustomId('zyro_ticket_add_select')
          .setPlaceholder('اختر العضو...')
          .setMaxValues(1);
        await interaction.reply({
          content: 'اختر اللي تبي تضيفه:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(userMenu)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else if (interaction.customId === 'zyro_ticket_rename_btn') {
        const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
        const ticket = interaction.channel ? ticketRecords.get(interaction.channel.id) : undefined;
        const perm = checkTicketPermission(actor, ticket, cfg, true);
        if (!perm.ok) {
          await interaction.reply({ content: perm.error || 'ما عندك صلاحية', flags: MessageFlags.Ephemeral });
          return;
        }
        const modal = new ModalBuilder()
          .setCustomId('zyro_ticket_rename_modal')
          .setTitle('تغيير اسم التذكرة');
        const input = new TextInputBuilder()
          .setCustomId('new_ticket_name')
          .setLabel('الاسم الجديد')
          .setStyle(TextInputStyle.Short)
          .setMaxLength(50)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
        await interaction.showModal(modal);
        return;
      } else if (interaction.customId === 'zyro_ticket_close') {
        const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
        if (!actor || !interaction.channel) return;
        const ticket = ticketRecords.get(interaction.channel.id);
        const isOpener = ticket && actor.id === ticket.openerId;
        if (!isOpener) {
          const perm = checkTicketPermission(actor, ticket, cfg, false);
          if (!perm.ok && !actor.permissions.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({
              content: perm.error || 'ما عندك صلاحية تقفل التذكرة',
              flags: MessageFlags.Ephemeral,
            });
            return;
          }
        }
        await interaction.deferReply();
        const msg = await performCloseTicket(interaction.guild, interaction.channel, actor, cfg);
        await interaction.editReply({ content: msg });
        return;
      } else if (interaction.customId.startsWith('zyro_selfrole:')) {
        const roleId = interaction.customId.slice('zyro_selfrole:'.length);
        const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
        if (!actor || !isValidSnowflake(roleId)) {
          await interaction.reply({ content: 'تعذر تحديث الرتبة', ephemeral: true });
          return;
        }
        await interaction.deferReply({ ephemeral: true });
        const ar = cfg.autoRole;
        const role = interaction.guild.roles.cache.get(roleId);
        if (!role || role.managed) {
          await interaction.editReply({ content: 'ذي الرتبة غير متاحة' });
          return;
        }
        if (actor.roles.cache.has(roleId)) {
          await actor.roles.remove(roleId, 'Zyro Self Role Toggle').catch(() => undefined);
          await interaction.editReply({ content: `انشالت منك رتبة <@&${roleId}>` });
        } else {
          if (ar && ar.selfRoleMultiSelect === false) {
            const panelRoleIds = (ar.selfRoleItems || [])
              .map((i) => i.roleId)
              .filter((rid) => rid !== roleId && actor.roles.cache.has(rid));
            if (panelRoleIds.length > 0) {
              await actor.roles.remove(panelRoleIds, 'Zyro Self Role Single').catch(() => undefined);
            }
          }
          await actor.roles.add(roleId, 'Zyro Self Role Toggle').catch(() => undefined);
          await interaction.editReply({ content: `انضافت لك رتبة <@&${roleId}>` });
        }
        return;
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'zyro_selfrole_select') {
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (!actor) return;
      await interaction.deferReply({ ephemeral: true });
      const selectedIds = interaction.values.filter((v) => isValidSnowflake(v));
      const ar = cfg.autoRole;
      const allPanelRoleIds = (ar?.selfRoleItems || []).map((i) => i.roleId).filter((rid) => isValidSnowflake(rid));
      const toRemove = allPanelRoleIds.filter((rid) => actor.roles.cache.has(rid) && !selectedIds.includes(rid));
      const toAdd = selectedIds.filter((rid) => !actor.roles.cache.has(rid) && interaction.guild!.roles.cache.has(rid));
      if (toRemove.length > 0) await actor.roles.remove(toRemove, 'Zyro Self Role Select').catch(() => undefined);
      if (toAdd.length > 0) await actor.roles.add(toAdd, 'Zyro Self Role Select').catch(() => undefined);
      const summary = selectedIds.length > 0 ? selectedIds.map((r) => `<@&${r}>`).join(' ') : 'تمت إزالة الرتب المحددة';
      await interaction.editReply({ content: `تم التحديث: ${summary}` });
      return;
    }

    // 7. Color Roles Numbered Select Menu
    if (interaction.isStringSelectMenu() && interaction.customId === 'zyro_color_select') {
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (!actor) return;
      await interaction.deferReply({ ephemeral: true });
      try {
        const msg = await assignColorRoleToMember(interaction.guild, actor, cfg, interaction.values[0]);
        await interaction.editReply({ content: msg });
      } catch (err) {
        await interaction.editReply({
          content: `ما قدرت أغير اللون: ${err instanceof Error ? err.message : 'تأكد من ترتيب رتبة البوت'}`,
        });
      }
      return;
    }

    // 7b. Legacy VIP Select Menu fallback
    if (interaction.isStringSelectMenu() && interaction.customId === 'zyro_vip_select') {
      await interaction.reply({
        content: 'تُمنح العضويات مباشرة عبر مالك الموقع.',
        ephemeral: true,
      });
      return;
    }

    // 8. Temporary Voice Channel Controls (Buttons, Select Menu, Modals, User Selects, Sub-Options)
    const handleTempVoiceAction = async (
      action: string,
      vcId: string,
      actor: GuildMember,
      src: ButtonInteraction | StringSelectMenuInteraction
    ): Promise<void> => {
      const record = tempVoiceRecords.get(vcId);
      if (!record) {
        await src.reply({ content: 'ذا الروم مو مسجل كروم مؤقت', ephemeral: true });
        return;
      }
      const vc = (src.guild!.channels.cache.get(vcId) ||
        (await src.guild!.channels.fetch(vcId).catch(() => null))) as VoiceChannel | null;
      if (!vc || !vc.isVoiceBased()) {
        tempVoiceRecords.delete(vcId);
        persistTempVoices();
        await src.reply({ content: 'الروم محذوف خلاص', ephemeral: true });
        return;
      }

      if (action === 'claim') {
        const ownerStillInside = vc.members.has(record.ownerId);
        if (record.ownerId === actor.id) {
          await src.reply({ content: 'أنت مالك الروم أصلاً', ephemeral: true });
          return;
        }
        if (ownerStillInside && !actor.permissions.has(PermissionFlagsBits.Administrator)) {
          await src.reply({ content: `المالك <@${record.ownerId}> موجود بالروم حالياً`, ephemeral: true });
          return;
        }
        await vc.permissionOverwrites.edit(actor.id, {
          ViewChannel: true,
          Connect: true,
          Speak: true,
          ManageChannels: true,
          MoveMembers: true,
          MuteMembers: true,
          DeafenMembers: true,
          SendMessages: true,
        }).catch(() => undefined);
        record.ownerId = actor.id;
        tempVoiceRecords.set(vcId, record);
        persistTempVoices();
        if (record.controlMessageId) {
          const msgObj = await vc.messages.fetch(record.controlMessageId).catch(() => null);
          if (msgObj) await msgObj.edit(buildTempVoicePanelPayload(cfg, record, vc)).catch(() => undefined);
        }
        await src.reply({ content: `صرت مالك الروم <@${actor.id}>`, ephemeral: true });
        return;
      }

      if (!canManageTempVoice(actor, record, cfg)) {
        await src.reply({ content: 'بس مالك الروم يقدر يعدل عليه', ephemeral: true });
        return;
      }

      if (action === 'rename') {
        const modal = new ModalBuilder()
          .setCustomId(`zyro_tv_modal:rename:${vcId}`)
          .setTitle('تغيير اسم الروم الصوتي');
        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId('tv_input')
              .setLabel('الاسم الجديد')
              .setStyle(TextInputStyle.Short)
              .setMaxLength(80)
              .setValue(vc.name.slice(0, 80))
              .setRequired(true)
          )
        );
        await src.showModal(modal);
        return;
      }

      if (action === 'limit') {
        const modal = new ModalBuilder()
          .setCustomId(`zyro_tv_modal:limit:${vcId}`)
          .setTitle('تحديد عدد الأعضاء بالروم');
        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId('tv_input')
              .setLabel('الحد الأقصى (0 = مفتوح، أو 1 إلى 99)')
              .setStyle(TextInputStyle.Short)
              .setMaxLength(2)
              .setValue(String(vc.userLimit || 0))
              .setRequired(true)
          )
        );
        await src.showModal(modal);
        return;
      }

      if (action === 'slowmode') {
        const modal = new ModalBuilder()
          .setCustomId(`zyro_tv_modal:slowmode:${vcId}`)
          .setTitle('الوضع البطيء لشات الروم');
        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId('tv_input')
              .setLabel('الثواني بين كل رسالة (0 إلى 21600)')
              .setStyle(TextInputStyle.Short)
              .setMaxLength(5)
              .setValue(String(vc.rateLimitPerUser || 0))
              .setRequired(true)
          )
        );
        await src.showModal(modal);
        return;
      }

      if (action === 'lock') {
        await vc.permissionOverwrites.edit(src.guild!.id, { Connect: false }).catch(() => undefined);
        await src.reply({ content: 'انقفل الروم 🔒', ephemeral: true });
        return;
      }

      if (action === 'unlock') {
        await vc.permissionOverwrites.edit(src.guild!.id, { Connect: null }).catch(() => undefined);
        await src.reply({ content: 'انفتح الروم 🔓', ephemeral: true });
        return;
      }

      if (action === 'hide') {
        await vc.permissionOverwrites.edit(src.guild!.id, { ViewChannel: false }).catch(() => undefined);
        await src.reply({ content: 'انخفى الروم 🙈', ephemeral: true });
        return;
      }

      if (action === 'show') {
        await vc.permissionOverwrites.edit(src.guild!.id, { ViewChannel: null }).catch(() => undefined);
        await src.reply({ content: 'ظهر الروم للجميع 👁️', ephemeral: true });
        return;
      }

      if (['permit', 'reject', 'kick', 'transfer', 'mute_member', 'unmute_member', 'deafen_member', 'undeafen_member'].includes(action)) {
        const userMenu = new UserSelectMenuBuilder()
          .setCustomId(`zyro_tv_user:${action}:${vcId}`)
          .setPlaceholder('اختر العضو...')
          .setMaxValues(1);
        const promptLabels: Record<string, string> = {
          permit: 'اختر العضو اللي بتسمح له يدخل:',
          reject: 'اختر العضو اللي بتمنعه وتطرده:',
          kick: 'اختر العضو اللي بتطرده من الفويس:',
          transfer: 'اختر العضو اللي بتنقل له الملكية:',
          mute_member: 'اختر العضو لكتم مايكه:',
          unmute_member: 'اختر العضو لفك كتم مايكه:',
          deafen_member: 'اختر العضو لكتم سماعته:',
          undeafen_member: 'اختر العضو لفك كتم سماعته:',
        };
        await src.reply({
          content: promptLabels[action] || 'اختر العضو:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(userMenu)],
          ephemeral: true,
        });
        return;
      }

      if (action === 'bitrate') {
        const maxKb = Math.floor((src.guild!.maximumBitrate || 96000) / 1000);
        const opts = [8, 32, 64, 96, 128, 256, 384]
          .filter((kb) => kb <= maxKb)
          .map((kb) =>
            new StringSelectMenuOptionBuilder().setLabel(`${kb} kbps`).setValue(String(kb * 1000))
          );
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`zyro_tv_opt:bitrate:${vcId}`)
          .setPlaceholder('اختر جودة الصوت...')
          .addOptions(opts);
        await src.reply({
          content: 'اختر جودة الصوت المطلوبة:',
          components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
          ephemeral: true,
        });
        return;
      }

      if (action === 'region') {
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`zyro_tv_opt:region:${vcId}`)
          .setPlaceholder('اختر المنطقة الصوتية...')
          .addOptions(
            new StringSelectMenuOptionBuilder().setLabel('تلقائي (Automatic)').setValue('auto'),
            new StringSelectMenuOptionBuilder().setLabel('الشرق الأوسط / أوروبا (Rotterdam)').setValue('rotterdam'),
            new StringSelectMenuOptionBuilder().setLabel('سنغافورة (Singapore)').setValue('singapore'),
            new StringSelectMenuOptionBuilder().setLabel('أمريكا الشرق (US East)').setValue('us-east'),
            new StringSelectMenuOptionBuilder().setLabel('البرازيل (Brazil)').setValue('brazil'),
            new StringSelectMenuOptionBuilder().setLabel('سيدني (Sydney)').setValue('sydney')
          );
        await src.reply({
          content: 'اختر سيرفر الصوت:',
          components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
          ephemeral: true,
        });
        return;
      }

      if (action === 'mute_all' || action === 'unmute_all') {
        await src.deferReply({ ephemeral: true });
        const muteState = action === 'mute_all';
        let count = 0;
        for (const m of vc.members.values()) {
          if (m.user.bot || m.id === record.ownerId) continue;
          await m.voice.setMute(muteState, 'Zyro Temp Voice Mass Mute').catch(() => undefined);
          count += 1;
        }
        await src.editReply({
          content: muteState ? `تم كتم ${count} أعضاء 🔇` : `تم فك الكتم عن ${count} أعضاء 🔊`,
        });
        return;
      }

      if (action === 'waiting_room') {
        await src.deferReply({ ephemeral: true });
        if (record.waitingChannelId) {
          const oldW = await src.guild!.channels.fetch(record.waitingChannelId).catch(() => null);
          if (oldW) await oldW.delete('Zyro Waiting Room Toggle').catch(() => undefined);
          record.waitingChannelId = undefined;
          tempVoiceRecords.set(vcId, record);
          persistTempVoices();
          await src.editReply({ content: 'تم حذف روم الانتظار' });
        } else {
          const wCh = await src.guild!.channels.create({
            name: `انتظار - ${vc.name}`.slice(0, 90),
            type: ChannelType.GuildVoice,
            parent: vc.parentId || undefined,
            userLimit: 10,
            permissionOverwrites: [
              { id: src.guild!.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect], deny: [PermissionFlagsBits.Speak] },
            ],
            reason: 'Zyro Temp Voice Waiting Room',
          });
          record.waitingChannelId = wCh.id;
          tempVoiceRecords.set(vcId, record);
          persistTempVoices();
          await src.editReply({ content: `انفتح روم انتظار <#${wCh.id}>` });
        }
        if (record.controlMessageId) {
          const msgObj = await vc.messages.fetch(record.controlMessageId).catch(() => null);
          if (msgObj) await msgObj.edit(buildTempVoicePanelPayload(cfg, record, vc)).catch(() => undefined);
        }
        return;
      }

      if (action === 'reset_perms') {
        await src.deferReply({ ephemeral: true });
        for (const ov of vc.permissionOverwrites.cache.values()) {
          if (ov.id === record.ownerId || ov.id === src.guild!.members.me?.id) continue;
          await ov.delete('Zyro Temp Voice Reset Perms').catch(() => undefined);
        }
        await src.editReply({ content: 'رجعت صلاحيات الروم للافتراضي ♻️' });
        return;
      }

      if (action === 'delete_room') {
        await src.reply({ content: 'بينحذف الروم الحين...', ephemeral: true });
        if (record.waitingChannelId) {
          const wCh = await src.guild!.channels.fetch(record.waitingChannelId).catch(() => null);
          if (wCh) await wCh.delete('Zyro Temp Voice owner delete').catch(() => undefined);
        }
        tempVoiceRecords.delete(vcId);
        persistTempVoices();
        setTimeout(() => {
          vc.delete('Zyro Temp Voice owner delete').catch(() => undefined);
        }, 800);
        return;
      }
    };

    if (interaction.isButton() && interaction.customId.startsWith('zyro_tv_btn:')) {
      const [, action, vcId] = interaction.customId.split(':');
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (actor && action && vcId) await handleTempVoiceAction(action, vcId, actor, interaction);
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('zyro_tv_select:')) {
      const vcId = interaction.customId.slice('zyro_tv_select:'.length);
      const action = interaction.values[0];
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (actor && action && vcId) await handleTempVoiceAction(action, vcId, actor, interaction);
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('zyro_tv_opt:')) {
      const [, action, vcId] = interaction.customId.split(':');
      const val = interaction.values[0];
      const record = tempVoiceRecords.get(vcId);
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (!record || !actor || !canManageTempVoice(actor, record, cfg)) {
        await interaction.reply({ content: 'ما عندك صلاحية', ephemeral: true });
        return;
      }
      const vc = (await interaction.guild.channels.fetch(vcId).catch(() => null)) as VoiceChannel | null;
      if (!vc || !vc.isVoiceBased()) return;
      if (action === 'bitrate') {
        const bps = Math.min(interaction.guild.maximumBitrate || 96000, Math.max(8000, Number(val) || 64000));
        await vc.setBitrate(bps).catch(() => undefined);
        await interaction.reply({ content: `صارت الجودة ${Math.round(bps / 1000)} kbps`, ephemeral: true });
      } else if (action === 'region') {
        await vc.setRTCRegion(val === 'auto' ? null : val).catch(() => undefined);
        await interaction.reply({ content: `تغيرت المنطقة الصوتية إلى ${val}`, ephemeral: true });
      }
      if (record.controlMessageId) {
        const msgObj = await vc.messages.fetch(record.controlMessageId).catch(() => null);
        if (msgObj) await msgObj.edit(buildTempVoicePanelPayload(cfg, record, vc)).catch(() => undefined);
      }
      return;
    }

    if (interaction.isUserSelectMenu() && interaction.customId.startsWith('zyro_tv_user:')) {
      const [, action, vcId] = interaction.customId.split(':');
      const record = tempVoiceRecords.get(vcId);
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (!record || !actor || !canManageTempVoice(actor, record, cfg)) {
        await interaction.reply({ content: 'ما عندك صلاحية', ephemeral: true });
        return;
      }
      const vc = (await interaction.guild.channels.fetch(vcId).catch(() => null)) as VoiceChannel | null;
      const targetMember = await interaction.guild.members.fetch(interaction.values[0]).catch(() => null);
      if (!vc || !vc.isVoiceBased() || !targetMember) {
        await interaction.reply({ content: 'ما لقيت العضو أو الروم', ephemeral: true });
        return;
      }
      if (action === 'permit') {
        await vc.permissionOverwrites.edit(targetMember.id, { ViewChannel: true, Connect: true, Speak: true }).catch(() => undefined);
        await interaction.reply({ content: `سمحت لـ <@${targetMember.id}> يدخل`, ephemeral: true });
      } else if (action === 'reject') {
        await vc.permissionOverwrites.edit(targetMember.id, { Connect: false }).catch(() => undefined);
        if (targetMember.voice.channelId === vc.id) await targetMember.voice.disconnect('Zyro Temp Voice Reject').catch(() => undefined);
        await interaction.reply({ content: `انمنع <@${targetMember.id}> من الروم ⛔`, ephemeral: true });
      } else if (action === 'kick') {
        if (targetMember.voice.channelId === vc.id) await targetMember.voice.disconnect('Zyro Temp Voice Kick').catch(() => undefined);
        await interaction.reply({ content: `انطرد <@${targetMember.id}> من الفويس`, ephemeral: true });
      } else if (action === 'transfer') {
        record.ownerId = targetMember.id;
        tempVoiceRecords.set(vcId, record);
        persistTempVoices();
        await vc.permissionOverwrites.edit(targetMember.id, {
          ViewChannel: true,
          Connect: true,
          Speak: true,
          ManageChannels: true,
          MoveMembers: true,
          MuteMembers: true,
          DeafenMembers: true,
          SendMessages: true,
        }).catch(() => undefined);
        if (record.controlMessageId) {
          const msgObj = await vc.messages.fetch(record.controlMessageId).catch(() => null);
          if (msgObj) await msgObj.edit(buildTempVoicePanelPayload(cfg, record, vc)).catch(() => undefined);
        }
        await interaction.reply({ content: `انتقلت الملكية لـ <@${targetMember.id}> 👑`, ephemeral: true });
      } else if (action === 'mute_member') {
        if (targetMember.voice.channelId === vc.id) await targetMember.voice.setMute(true).catch(() => undefined);
        await interaction.reply({ content: `انكتم مايك <@${targetMember.id}> 🔇`, ephemeral: true });
      } else if (action === 'unmute_member') {
        if (targetMember.voice.channelId === vc.id) await targetMember.voice.setMute(false).catch(() => undefined);
        await interaction.reply({ content: `انفك مايك <@${targetMember.id}> 🎙️`, ephemeral: true });
      } else if (action === 'deafen_member') {
        if (targetMember.voice.channelId === vc.id) await targetMember.voice.setDeaf(true).catch(() => undefined);
        await interaction.reply({ content: `انكتمت سماعة <@${targetMember.id}> 🔕`, ephemeral: true });
      } else if (action === 'undeafen_member') {
        if (targetMember.voice.channelId === vc.id) await targetMember.voice.setDeaf(false).catch(() => undefined);
        await interaction.reply({ content: `انفكت سماعة <@${targetMember.id}> 🔊`, ephemeral: true });
      }
      return;
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith('zyro_tv_modal:')) {
      const [, action, vcId] = interaction.customId.split(':');
      const val = interaction.fields.getTextInputValue('tv_input').trim();
      const record = tempVoiceRecords.get(vcId);
      const actor = await resolveInteractionActor(interaction.guild, interaction.member, interaction.user.id);
      if (!record || !actor || !canManageTempVoice(actor, record, cfg)) {
        await interaction.reply({ content: 'ما عندك صلاحية', ephemeral: true });
        return;
      }
      const vc = (await interaction.guild.channels.fetch(vcId).catch(() => null)) as VoiceChannel | null;
      if (!vc || !vc.isVoiceBased()) return;
      if (action === 'rename') {
        await vc.setName(val.slice(0, 90) || vc.name).catch(() => undefined);
        await interaction.reply({ content: `تغير اسم الروم إلى ${val.slice(0, 90)}`, ephemeral: true });
      } else if (action === 'limit') {
        const lim = Math.min(99, Math.max(0, Number(val) || 0));
        await vc.setUserLimit(lim).catch(() => undefined);
        await interaction.reply({ content: lim === 0 ? 'صار الروم مفتوح بدون حد' : `صار حد الروم ${lim}`, ephemeral: true });
      } else if (action === 'slowmode') {
        const secs = Math.min(21600, Math.max(0, Number(val) || 0));
        await vc.setRateLimitPerUser(secs).catch(() => undefined);
        await interaction.reply({ content: secs === 0 ? 'انطفى الوضع البطيء' : `صار الوضع البطيء ${secs} ثانية`, ephemeral: true });
      }
      if (record.controlMessageId) {
        const msgObj = await vc.messages.fetch(record.controlMessageId).catch(() => null);
        if (msgObj) await msgObj.edit(buildTempVoicePanelPayload(cfg, record, vc)).catch(() => undefined);
      }
      return;
    }
    } catch (err) {
      if (isIgnorableDiscordError(err)) {
        console.warn(`[${botLabel}] Ignored stale/duplicate interaction (${interaction.id}):`, (err as Error).message);
        return;
      }
      console.error(`[${botLabel}] InteractionCreate error:`, err);
      if (!interaction.isAutocomplete()) {
        const fallback = { content: 'صار خطأ بسيط أثناء تنفيذ الطلب، حاول مرة ثانية.' };
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply(fallback).catch(() => undefined);
        } else {
          await interaction.reply({ ...fallback, flags: MessageFlags.Ephemeral }).catch(() => undefined);
        }
      }
    }
  });

  client.on(Events.MessageCreate, async (message: Message) => {
    if (message.author.bot || !message.guild || shouldSkipForMainBot(message.guild.id)) return;

    // Cross-client & gateway-replay deduplication (guarantees single response per message)
    const nowMsgMs = Date.now();
    const seenAt = processedMessageIds.get(message.id);
    if (seenAt && nowMsgMs - seenAt < 60_000) return;
    processedMessageIds.set(message.id, nowMsgMs);
    if (processedMessageIds.size > 5000) {
      for (const [mid, ts] of processedMessageIds.entries()) {
        if (nowMsgMs - ts > 60_000) processedMessageIds.delete(mid);
      }
    }

    const cfg = getOrCreateGuildConfig(message.guild.id, message.guild.name);

    // 1. Dedicated Broadcast Relay Channel (forwards text, custom emojis, stickers, images/files to members)
    if (cfg.broadcastRelayEnabled && cfg.broadcastChannelId && message.channel.id === cfg.broadcastChannelId) {
      try {
        const files: Array<{ attachment: string; name?: string }> = [];
        for (const att of message.attachments.values()) {
          files.push({ attachment: att.url, name: att.name || 'attachment.png' });
        }

        const stickerNotes: string[] = [];
        for (const sticker of message.stickers.values()) {
          if (sticker.format !== 3) {
            const ext = sticker.format === 4 ? 'gif' : 'png';
            files.push({
              attachment: `https://media.discordapp.net/stickers/${sticker.id}.${ext}?size=320`,
              name: `${sticker.name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'sticker'}.${ext}`,
            });
          } else {
            stickerNotes.push(`[ملصق: ${sticker.name}]`);
          }
        }

        const textParts = [message.content.trim(), ...stickerNotes].filter(Boolean);
        const finalText = textParts.join('\n');
        if (!finalText && files.length === 0) return;

        const members = await message.guild.members.fetch();
        let sentCount = 0;

        for (const m of members.values()) {
          if (m.user.bot) continue;
          if (cfg.broadcastTargetRoleId && !m.roles.cache.has(cfg.broadcastTargetRoleId)) continue;

          if (cfg.broadcastRelayAsEmbed) {
            const embed = new EmbedBuilder()
              .setAuthor({
                name: message.guild.name,
                iconURL: message.guild.iconURL() || undefined,
              })
              .setColor(0x7c3aed);
            if (finalText) embed.setDescription(finalText);
            await m.send({ embeds: [embed], files }).catch(() => undefined);
          } else {
            await m.send({
              content: finalText || undefined,
              files,
            }).catch(() => undefined);
          }
          sentCount += 1;
          await new Promise((r) => setTimeout(r, 140));
        }

        await message.react('✅').catch(() => undefined);
        broadcastEvent({
          id: `evt_${Date.now()}`,
          guildId: message.guild.id,
          eventType: 'BROADCAST_RELAYED',
          actor: message.author.username,
          target: cfg.broadcastTargetRoleId ? 'رتبة محددة' : 'جميع الأعضاء',
          details: `تم إرسال برودكاست تلقائي من الروم إلى ${sentCount} عضو`,
          severity: 'info',
          channel: `#${'name' in message.channel ? message.channel.name : cfg.broadcastChannelId}`,
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error('Broadcast relay error:', err);
      }
      return;
    }

    // 2. Auto-Protection
    const verdict = evaluateProtection(cfg, message.content, message.author.tag);
    if (verdict.blocked && !message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
      await message.delete().catch(() => undefined);
      const evt: RealtimeEvent = {
        id: `evt_${Date.now()}`,
        guildId: message.guild.id,
        eventType: 'PROTECTION_BLOCK',
        actor: message.author.username,
        details: `${verdict.reason} (${verdict.action})`,
        severity: 'warning',
        channel: `#${'name' in message.channel ? message.channel.name : 'channel'}`,
        createdAt: new Date().toISOString(),
      };
      broadcastEvent(evt);
      if (cfg.logChannelId) {
        const logCh = message.guild.channels.cache.get(cfg.logChannelId);
        if (logCh && logCh.isTextBased()) {
          await logCh.send(`⚠️ **حماية السيرفر:** ${evt.details}`).catch(() => undefined);
        }
      }
      await dispatchWebhookAlert(cfg.webhookAlertUrl, 'تنبيه حماية السيرفر', evt.details, 'warning');
      return;
    }

    // Precompute custom triggers (Say, Economy, Credit Admin) so Auto-Reply & Auto-Line never double-post
    const rawContent = message.content.trim();
    const matchCustomTrigger = (trigRaw?: string): { matched: true; rest: string } | { matched: false } => {
      const trig = (trigRaw || '').trim();
      if (!trig) return { matched: false };
      const rawLower = rawContent.toLowerCase();
      const trigLower = trig.toLowerCase();
      if (rawLower === trigLower) return { matched: true, rest: '' };
      if (rawLower.startsWith(trigLower + ' ')) {
        return { matched: true, rest: rawContent.slice(trig.length).trim() };
      }
      return { matched: false };
    };

    // 2.3 Bot Speech ("Say" Command — Role-Gated, Deletes Author Message & Posts as Bot)
    const sayMatch = cfg.say?.enabled ? matchCustomTrigger(cfg.say.commandTrigger || '-قول') : { matched: false as const };
    if (sayMatch.matched && message.member && !(cfg.say?.ignoredChannelIds || []).includes(message.channel.id)) {
      const isAdmin = cfg.say?.allowAdmins !== false && message.member.permissions.has(PermissionFlagsBits.Administrator);
      const hasRole = (cfg.say?.allowedRoleIds || []).some((rid) => message.member!.roles.cache.has(rid));
      if (isAdmin || hasRole) {
        const attFiles = Array.from(message.attachments.values()).map((att) => ({
          attachment: att.url,
          name: att.name || 'image.png',
        }));
        const sayText = sayMatch.rest.trim();
        if (sayText || attFiles.length > 0) {
          if (cfg.say?.deleteAuthorMessage !== false) {
            await message.delete().catch(() => undefined);
          }
          if ('send' in message.channel) {
            if (cfg.say?.useEmbed) {
              const colorNum = parseInt((cfg.say?.embedColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
              const embed = new EmbedBuilder().setColor(colorNum);
              if (sayText) embed.setDescription(sayText.slice(0, 4000));
              await message.channel.send({ embeds: [embed], files: attFiles }).catch(() => undefined);
            } else {
              await message.channel
                .send({ content: sayText ? sayText.slice(0, 2000) : undefined, files: attFiles })
                .catch(() => undefined);
            }
          }
        }
        return;
      }
    }

    const balanceTrigMatch = cfg.credits?.enabled ? matchCustomTrigger(cfg.credits.balanceCommandTrigger) : { matched: false as const };
    const rankTrigMatch = cfg.levels?.enabled ? matchCustomTrigger(cfg.levels.rankCommandTrigger) : { matched: false as const };
    const transferTrigMatch =
      cfg.credits?.enabled && cfg.credits.transferEnabled
        ? matchCustomTrigger(cfg.credits.transferCommandTrigger)
        : { matched: false as const };
    const dailyTrigMatch =
      cfg.credits?.enabled && cfg.credits.dailyBonusEnabled
        ? matchCustomTrigger(cfg.credits.dailyCommandTrigger)
        : { matched: false as const };
    const adminAddMatch = cfg.credits?.enabled
      ? matchCustomTrigger(cfg.credits.adminAddCommandTrigger || '-اعطاء')
      : { matched: false as const };
    const adminRemoveMatch = cfg.credits?.enabled
      ? matchCustomTrigger(cfg.credits.adminRemoveCommandTrigger || '-خصم')
      : { matched: false as const };
    const adminResetMatch = cfg.credits?.enabled
      ? matchCustomTrigger(cfg.credits.adminResetCommandTrigger || '-تصفير_رصيد')
      : { matched: false as const };

    const isEconomyCommand =
      balanceTrigMatch.matched ||
      rankTrigMatch.matched ||
      transferTrigMatch.matched ||
      dailyTrigMatch.matched ||
      adminAddMatch.matched ||
      adminRemoveMatch.matched ||
      adminResetMatch.matched;

    // 2.5 Auto-Replies on Specific Trigger Messages (skipped for economy triggers)
    const msgLower = rawContent.toLowerCase();
    if (!isEconomyCommand && msgLower && (cfg.autoReplies || []).length > 0) {
      for (const rule of cfg.autoReplies || []) {
        if (!rule.enabled || !rule.trigger?.trim()) continue;
        if (rule.channelId && rule.channelId !== message.channel.id) continue;
        const trigLower = rule.trigger.trim().toLowerCase();
        const isMatch =
          rule.matchMode === 'contains' ? msgLower.includes(trigLower) : msgLower === trigLower;
        if (!isMatch) continue;

        const replyContent =
          rule.replyType !== 'image' && rule.replyText?.trim()
            ? rule.replyText
                .trim()
                .replace(/\{user\}/g, `<@${message.author.id}>`)
                .replace(/\{server\}/g, message.guild.name)
            : '';

        const replyFiles: AttachmentBuilder[] = [];
        if (rule.replyType !== 'text' && rule.replyImageUrl) {
          const localReplyImg = resolveLocalBannerPath(rule.replyImageUrl);
          if (localReplyImg) {
            replyFiles.push(new AttachmentBuilder(localReplyImg, { name: path.basename(localReplyImg) }));
          }
        }

        if (replyContent || replyFiles.length > 0) {
          const payload = {
            ...(replyContent ? { content: replyContent.slice(0, 2000) } : {}),
            ...(replyFiles.length > 0 ? { files: replyFiles } : {}),
          };
          if (rule.replyAsReply !== false) {
            await message.reply(payload).catch(() => undefined);
          } else if ('send' in message.channel) {
            await message.channel.send(payload).catch(() => undefined);
          }
        }
        break;
      }
    }

    // 2.6 Auto-Line / Image After Every Message in Selected Channels (skipped for economy triggers to prevent double images)
    if (
      !isEconomyCommand &&
      cfg.autoLineEnabled &&
      cfg.autoLineImageUrl &&
      (cfg.autoLineChannelIds || []).includes(message.channel.id) &&
      'send' in message.channel
    ) {
      const localLine = resolveLocalBannerPath(cfg.autoLineImageUrl);
      if (localLine) {
        const lineAttachment = await prepareAutoLineAttachment(
          localLine,
          cfg.autoLineWidth,
          cfg.autoLineHeight
        );
        await message.channel.send({ files: [lineAttachment] }).catch(() => undefined);
      }
    }

    // 2.7 Color Roles Number Shortcut inside Dedicated Colors Channel
    if (
      cfg.colors?.enabled &&
      cfg.colors.channelId &&
      message.channel.id === cfg.colors.channelId &&
      message.member
    ) {
      const trimmedNum = rawContent;
      const matchedColor = (cfg.colors.items || []).find(
        (c) => c.number.trim() === trimmedNum
      );
      if (matchedColor) {
        await assignColorRoleToMember(message.guild, message.member, cfg, matchedColor.id).catch(() => undefined);
        await message.react('✅').catch(() => undefined);
        return;
      }
    }

    // 2.75 Discord-Only Credit Admin Text Commands (-اعطاء, -خصم, -تصفير_رصيد)
    if (adminAddMatch.matched || adminRemoveMatch.matched || adminResetMatch.matched) {
      if (!hasCreditsAdminAccess(message.member, cfg)) {
        await message.reply('❌ هذا الأمر متاح فقط للإدارة أو الرتب المصرح لها بتعديل الأرصدة.').catch(() => undefined);
        return;
      }
      const cur = cfg.credits?.currencyName || 'كوينز';
      const restText = adminAddMatch.matched
        ? adminAddMatch.rest
        : adminRemoveMatch.matched
          ? adminRemoveMatch.rest
          : adminResetMatch.matched
            ? adminResetMatch.rest
            : '';

      if (adminResetMatch.matched && /^(الكل|all)$/i.test(restText.trim())) {
        let affected = 0;
        const nowIso = new Date().toISOString();
        for (const [k, rec] of memberEconomy.entries()) {
          if (rec.guildId === message.guild.id && rec.credits > 0) {
            rec.credits = 0;
            rec.updatedAt = nowIso;
            memberEconomy.set(k, rec);
            affected += 1;
          }
        }
        persistMemberEconomy();
        recordCreditTransaction({
          guildId: message.guild.id,
          type: 'reset_all',
          actorId: message.author.id,
          actorName: message.member?.displayName || message.author.username,
          targetId: 'all',
          targetName: `جميع الأعضاء (${affected})`,
          amount: 0,
          reason: 'تصفير شامل من الديسكورد',
        });
        await sendCreditsAuditDiscordLog(
          message.guild,
          cfg,
          `🧹 قام الإداري <@${message.author.id}> بتصفير أرصدة جميع أعضاء السيرفر (${affected} عضو).`
        );
        await message.reply(`🧹 تم تصفير أرصدة **${affected}** عضو في السيرفر.`).catch(() => undefined);
        return;
      }

      const tokens = restText.split(/\s+/).filter(Boolean);
      let targetMember = message.mentions.members?.first() || null;
      if (!targetMember) {
        const idTok = tokens.find((t) => /^\d{15,22}$/.test(t.replace(/[<@!>]/g, '')));
        if (idTok) {
          targetMember = await message.guild.members.fetch(idTok.replace(/[<@!>]/g, '')).catch(() => null);
        }
      }
      if (!targetMember || targetMember.user.bot) {
        const cmdHint = adminAddMatch.matched
          ? cfg.credits?.adminAddCommandTrigger || '-اعطاء'
          : adminRemoveMatch.matched
            ? cfg.credits?.adminRemoveCommandTrigger || '-خصم'
            : cfg.credits?.adminResetCommandTrigger || '-تصفير_رصيد';
        await message.reply(`الاستخدام الصحيح: \`${cmdHint} @العضو${adminResetMatch.matched ? '' : ' المبلغ [السبب]'}\``).catch(() => undefined);
        return;
      }

      const rec = getOrCreateMemberEconomy(message.guild.id, {
        id: targetMember.id,
        username: targetMember.user.username,
        globalName: targetMember.displayName || targetMember.user.globalName || targetMember.user.username,
        avatarUrl: targetMember.user.displayAvatarURL({ extension: 'png', size: 256 }),
      });

      if (adminResetMatch.matched) {
        rec.credits = 0;
        rec.updatedAt = new Date().toISOString();
        memberEconomy.set(economyKey(message.guild.id, targetMember.id), rec);
        persistMemberEconomy();
        recordCreditTransaction({
          guildId: message.guild.id,
          type: 'reset_member',
          actorId: message.author.id,
          actorName: message.member?.displayName || message.author.username,
          targetId: targetMember.id,
          targetName: rec.globalName,
          amount: 0,
          reason: 'تصفير رصيد من الديسكورد',
        });
        await sendCreditsAuditDiscordLog(
          message.guild,
          cfg,
          `🧹 قام الإداري <@${message.author.id}> بتصفير رصيد <@${targetMember.id}>.`
        );
        await message.reply(`🧹 تم تصفير رصيد <@${targetMember.id}> بالكامل.`).catch(() => undefined);
        return;
      }

      const amountTokIdx = tokens.findIndex((t) => /^\d+$/.test(t) && t.length <= 10);
      const amount = amountTokIdx >= 0 ? Math.floor(Number(tokens[amountTokIdx])) : 0;
      if (!amount || amount <= 0) {
        await message.reply('حدد مبلغاً أكبر من صفر.').catch(() => undefined);
        return;
      }
      const reason = tokens
        .filter((t, idx) => idx !== amountTokIdx && !/^<@!?\d+>$/.test(t) && t !== targetMember!.id)
        .join(' ')
        .slice(0, 120);

      if (adminAddMatch.matched) {
        rec.credits += amount;
      } else {
        rec.credits = Math.max(0, rec.credits - amount);
      }
      rec.updatedAt = new Date().toISOString();
      memberEconomy.set(economyKey(message.guild.id, targetMember.id), rec);
      persistMemberEconomy();

      recordCreditTransaction({
        guildId: message.guild.id,
        type: adminAddMatch.matched ? 'admin_add' : 'admin_remove',
        actorId: message.author.id,
        actorName: message.member?.displayName || message.author.username,
        targetId: targetMember.id,
        targetName: rec.globalName,
        amount,
        reason: reason || undefined,
      });

      const msgOut = adminAddMatch.matched
        ? `✅ تم إضافة **+${amount.toLocaleString('en-US')} ${cur}** إلى <@${targetMember.id}> · رصيده الحالي: **${rec.credits.toLocaleString('en-US')} ${cur}**`
        : `✅ تم خصم **-${amount.toLocaleString('en-US')} ${cur}** من <@${targetMember.id}> · رصيده الحالي: **${rec.credits.toLocaleString('en-US')} ${cur}**`;

      await sendCreditsAuditDiscordLog(
        message.guild,
        cfg,
        `🪙 قام الإداري <@${message.author.id}>: ${msgOut}${reason ? ` · السبب: ${reason}` : ''}`
      );
      broadcastEvent({
        id: `evt_${Date.now()}`,
        guildId: message.guild.id,
        eventType: 'CREDITS_UPDATED',
        actor: message.author.username,
        target: targetMember.user.username,
        details: msgOut.replace(/\*\*/g, ''),
        severity: 'info',
        createdAt: new Date().toISOString(),
      });
      await message.reply(msgOut).catch(() => undefined);
      return;
    }

    // 2.8 Custom Economy / Levels Triggers (e.g. -رصيدي, -تحويل, -راتب, -لفل)
    if (balanceTrigMatch.matched || rankTrigMatch.matched) {
      const restText = balanceTrigMatch.matched ? balanceTrigMatch.rest : rankTrigMatch.matched ? rankTrigMatch.rest : '';
      let targetMember = message.mentions.members?.first() || null;
      if (!targetMember && restText) {
        const idMatch = restText.match(/\b\d{15,22}\b/);
        if (idMatch) {
          targetMember = await message.guild.members.fetch(idMatch[0]).catch(() => null);
        }
      }
      const subjectUser = targetMember?.user || message.author;
      const subjectDisplay = targetMember?.displayName || subjectUser.globalName || subjectUser.username;
      const rec = getOrCreateMemberEconomy(message.guild.id, {
        id: subjectUser.id,
        username: subjectUser.username,
        globalName: subjectDisplay,
        avatarUrl: subjectUser.displayAvatarURL({ extension: 'png', size: 256 }),
      });
      persistMemberEconomy();
      const png = await renderMemberStatsCard({
        guild: message.guild,
        cfg,
        rec,
        avatarUrl: subjectUser.displayAvatarURL({ extension: 'png', size: 256 }),
      });
      const cardFile = new AttachmentBuilder(png, { name: 'zyro-card.png' });
      await message.reply({ files: [cardFile] }).catch(() => undefined);
      return;
    }

    if (transferTrigMatch.matched) {
      const restText = transferTrigMatch.rest;
      let recipientMember = message.mentions.members?.first() || null;
      const tokens = restText.split(/\s+/).filter(Boolean);
      if (!recipientMember) {
        const idTok = tokens.find((t) => /^\d{15,22}$/.test(t));
        if (idTok) {
          recipientMember = await message.guild.members.fetch(idTok).catch(() => null);
        }
      }
      const amountTok = tokens.find((t) => /^\d+$/.test(t) && t.length <= 10);
      const amount = amountTok ? Math.floor(Number(amountTok)) : 0;

      if (!recipientMember || !amount || amount <= 0) {
        const usageCmd = cfg.credits?.transferCommandTrigger || '-تحويل';
        await message.reply(`الاستخدام الصحيح: \`${usageCmd} @العضو المبلغ\``).catch(() => undefined);
        return;
      }

      const result = await executeMemberCreditTransfer({
        guild: message.guild,
        cfg,
        senderUser: message.author,
        senderDisplay: message.member?.displayName || message.author.globalName || message.author.username,
        recipientUser: recipientMember.user,
        recipientDisplay: recipientMember.displayName || recipientMember.user.globalName || recipientMember.user.username,
        amount,
      });
      await message.reply(result.message).catch(() => undefined);
      return;
    }

    if (dailyTrigMatch.matched) {
      const rec = getOrCreateMemberEconomy(message.guild.id, {
        id: message.author.id,
        username: message.author.username,
        globalName: message.member?.displayName || message.author.globalName || message.author.username,
        avatarUrl: message.author.displayAvatarURL({ extension: 'png', size: 256 }),
      });
      const now = Date.now();
      const cooldownMs = 24 * 3600 * 1000;
      if (rec.lastDailyAt && now - rec.lastDailyAt < cooldownMs) {
        const remainingMs = cooldownMs - (now - rec.lastDailyAt);
        const hrs = Math.floor(remainingMs / 3600000);
        const mins = Math.ceil((remainingMs % 3600000) / 60000);
        await message
          .reply(`⏳ يمكنك استلام المكافأة اليومية القادمة بعد **${hrs} ساعة و ${mins} دقيقة**.`)
          .catch(() => undefined);
        return;
      }
      const dailyAmt = Math.max(1, Math.floor(Number(cfg.credits?.dailyAmount) || 100));
      rec.credits += dailyAmt;
      rec.lastDailyAt = now;
      rec.updatedAt = new Date(now).toISOString();
      memberEconomy.set(economyKey(message.guild.id, message.author.id), rec);
      persistMemberEconomy();
      recordCreditTransaction({
        guildId: message.guild.id,
        type: 'daily',
        actorId: message.author.id,
        actorName: rec.globalName,
        targetId: message.author.id,
        targetName: rec.globalName,
        amount: dailyAmt,
        reason: 'مكافأة يومية',
      });
      const cur = cfg.credits?.currencyName || 'كوينز';
      await message
        .reply(`🎁 تم إضافة **${dailyAmt.toLocaleString('en-US')} ${cur}** لحسابك! رصيدك الحالي: **${rec.credits.toLocaleString('en-US')} ${cur}**`)
        .catch(() => undefined);
      return;
    }

    // 2.9 Text XP Tracking (supports 0s cooldown to count spam messages when enabled)
    if (cfg.levels?.enabled && message.member) {
      const ignoredCh = (cfg.levels.ignoredChannelIds || []).includes(message.channel.id);
      const ignoredRole = (cfg.levels.ignoredRoleIds || []).some((rid) => message.member!.roles.cache.has(rid));
      if (!ignoredCh && !ignoredRole) {
        const rec = getOrCreateMemberEconomy(message.guild.id, {
          id: message.author.id,
          username: message.author.username,
          globalName: message.member.displayName || message.author.globalName || message.author.username,
          avatarUrl: message.author.displayAvatarURL({ extension: 'png', size: 256 }),
        });
        const cooldownSec = Math.max(0, Number(cfg.levels.messageCooldownSeconds ?? 0));
        const cooldownMs = cooldownSec * 1000;
        const now = Date.now();
        if (cooldownMs === 0 || !rec.lastMessageXpAt || now - rec.lastMessageXpAt >= cooldownMs) {
          rec.lastMessageXpAt = now;
          const xpGain = Math.max(1, Math.min(500, Number(cfg.levels.xpPerMessage) || 15));
          void awardMemberXp({
            guild: message.guild,
            member: message.member,
            cfg,
            xpDelta: xpGain,
            addMessages: 1,
          }).catch(() => undefined);
        } else {
          rec.totalMessages += 1;
          rec.updatedAt = new Date(now).toISOString();
          memberEconomy.set(economyKey(message.guild.id, message.author.id), rec);
          persistMemberEconomy();
        }
      }
    }

    // 3. Prefix Commands OR @Bot Mention Commands
    const prefix = cfg.prefix || '!';
    const mentionPrefixA = `<@${client.user!.id}>`;
    const mentionPrefixB = `<@!${client.user!.id}>`;

    let body = '';
    if (rawContent.startsWith(prefix)) {
      body = rawContent.slice(prefix.length).trim();
    } else if (rawContent.startsWith(mentionPrefixA)) {
      body = rawContent.slice(mentionPrefixA.length).trim();
    } else if (rawContent.startsWith(mentionPrefixB)) {
      body = rawContent.slice(mentionPrefixB.length).trim();
    } else {
      return;
    }

    if (!body) return;
    const args = body.split(/\s+/);
    const trigger = args.shift()?.toLowerCase();
    if (!trigger) return;

    const replyFn = async (payload: string | { embeds?: EmbedBuilder[]; content?: string }) => {
      if (typeof payload === 'string') {
        await message.reply({ content: payload });
      } else {
        await message.reply(payload);
      }
    };

    const targetMember = message.mentions.members?.first() || null;
    const targetRole = message.mentions.roles?.first();

    // Check Custom & AI Commands first
    const customCmd = (cfg.customCommands || []).find(
      (c) => c.enabled && c.name.trim().toLowerCase() === trigger
    );

    if (customCmd) {
      if (customCmd.deleteInvocation) {
        await message.delete().catch(() => undefined);
      }
      try {
        await executeCustomCommand({
          custom: customCmd,
          cfg,
          guild: message.guild,
          channel: message.channel,
          member: message.member,
          author: message.author,
          targetMember,
          argsText: args.join(' '),
          canAwaitPrompt: true,
          replyFn: customCmd.deleteInvocation
            ? async (payload) => {
                if ('send' in message.channel) {
                  await message.channel.send(typeof payload === 'string' ? { content: payload } : payload);
                }
              }
            : replyFn,
        });
      } catch (err) {
        await replyFn(`ما تنفذ الأمر: ${err instanceof Error ? err.message : 'صار خطأ'}`).catch(() => undefined);
      }
      return;
    }

    // Check Built-in System Commands (supporting custom trigger rename!)
    const matchedSys = (cfg.enabledCommands || []).find((sysName) => {
      const ov = cfg.commandOverrides?.[sysName];
      const customName = ov?.customName?.trim().toLowerCase();
      return trigger === sysName.toLowerCase() || (Boolean(customName) && trigger === customName);
    });

    if (!matchedSys) return;

    const ov = cfg.commandOverrides?.[matchedSys];
    if (ov?.deleteInvocation) {
      await message.delete().catch(() => undefined);
    }

    try {
      await executeSystemCommand({
        cmdName: matchedSys,
        cfg,
        guild: message.guild,
        channel: message.channel,
        member: message.member,
        author: message.author,
        targetMember,
        targetRoleId: targetRole?.id,
        args,
        replyFn: ov?.deleteInvocation
          ? async (payload) => {
              if ('send' in message.channel) {
                await message.channel.send(typeof payload === 'string' ? { content: payload } : payload);
              }
            }
          : replyFn,
      });
    } catch (err) {
      await replyFn(`ما تنفذ الأمر: ${err instanceof Error ? err.message : 'تأكد من الصلاحيات'}`).catch(() => undefined);
    }
  });
}

async function bootDiscordBot(): Promise<void> {
  const token = getActiveMainBotToken();
  if (!token) {
    mainBotLastError = '';
    return;
  }

  if (discordClient) {
    try {
      await discordClient.destroy();
    } catch {
      // ignore destroy error
    }
    discordClient = null;
  }

  const client = createZyroDiscordClient();
  attachZyroBotHandlers(client, {
    isMainBot: true,
    getPresence: () => mainBotSettings.presence,
  });

  discordClient = client;
  try {
    await client.login(token);
    mainBotLastError = '';
  } catch (err) {
    mainBotLastError = err instanceof Error ? err.message : 'فشل تسجيل دخول البوت الأساسي';
    console.error('Discord bot login error:', mainBotLastError);
  }
}

async function stopCustomBotClient(botId: string): Promise<void> {
  const existing = customBotClients.get(botId);
  if (existing) {
    try {
      await existing.destroy();
    } catch {
      // ignore
    }
    customBotClients.delete(botId);
  }
}

async function startCustomBotClient(record: HostedBotRecord): Promise<{ ok: boolean; error?: string }> {
  await stopCustomBotClient(record.id);
  const token = decryptSecret(record.encryptedToken);
  if (!token) {
    record.lastError = 'التوكن غير صالح أو مفقود';
    record.updatedAt = new Date().toISOString();
    customBotRecords.set(record.id, record);
    persistCustomBots();
    return { ok: false, error: record.lastError };
  }

  const client = createZyroDiscordClient();
  attachZyroBotHandlers(client, {
    isMainBot: false,
    botRecordId: record.id,
    getPresence: () => customBotRecords.get(record.id)?.presence || record.presence,
  });
  customBotClients.set(record.id, client);

  try {
    await client.login(token);
    record.lastError = '';
    record.updatedAt = new Date().toISOString();
    customBotRecords.set(record.id, record);
    persistCustomBots();
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'فشل تشغيل البوت الخاص (تأكد من التوكن والـ Intents)';
    record.lastError = msg;
    record.updatedAt = new Date().toISOString();
    customBotRecords.set(record.id, record);
    persistCustomBots();
    await stopCustomBotClient(record.id);
    return { ok: false, error: msg };
  }
}

function bootAllCustomBots(): void {
  for (const record of customBotRecords.values()) {
    if (record.enabled) {
      void startCustomBotClient(record);
    }
  }
}

function toHostedBotSummary(record: HostedBotRecord): HostedBotSummary {
  const client = customBotClients.get(record.id);
  const connected = Boolean(client?.isReady());
  const botId = client?.user?.id || record.botId;
  const guildIds = client?.isReady() ? Array.from(client.guilds.cache.keys()) : record.guildIds;
  return {
    id: record.id,
    ownerDiscordId: record.ownerDiscordId,
    ownerUsername: record.ownerUsername,
    name: client?.user?.username || record.name,
    botId,
    botTag: client?.user?.tag || record.botTag,
    avatarUrl: client?.user?.displayAvatarURL({ extension: 'png', size: 256 }) || record.avatarUrl,
    guildCount: guildIds.length,
    guildIds,
    inviteUrl: botId
      ? `https://discord.com/oauth2/authorize?client_id=${botId}&permissions=8&scope=bot%20applications.commands`
      : undefined,
    enabled: record.enabled,
    connected,
    hasToken: Boolean(record.encryptedToken),
    tokenPreview: maskTokenPreview(undefined, record.tokenLast4),
    lastError: record.lastError || undefined,
    presence: record.presence,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function userCanHostCustomBot(userId: string, username?: string | null): boolean {
  if (isSiteOwnerUser({ username })) return true;
  if (platformSettings.customBotAccess === 'all') return true;
  for (const [, session] of sessionStore.entries()) {
    if (session.user.id === userId) {
      for (const gid of session.adminGuildIds) {
        if (getGuildProLicense(gid).active) return true;
      }
    }
  }
  return false;
}

function buildMainBotAdminView(): MainBotAdminView {
  const activeToken = getActiveMainBotToken();
  const botId = discordClient?.user?.id;
  return {
    connected: Boolean(discordClient?.isReady()),
    botId,
    botTag: discordClient?.user?.tag || undefined,
    username: discordClient?.user?.username || mainBotSettings.username,
    avatarUrl: discordClient?.user?.displayAvatarURL({ extension: 'png', size: 256 }) || mainBotSettings.avatarUrl,
    guildCount: discordClient?.guilds.cache.size || 0,
    inviteUrl: botId
      ? `https://discord.com/oauth2/authorize?client_id=${botId}&permissions=8&scope=bot%20applications.commands`
      : undefined,
    hasCustomToken: Boolean(mainBotSettings.encryptedToken),
    envTokenConfigured: Boolean(process.env.DISCORD_BOT_TOKEN?.trim()),
    tokenPreview: maskTokenPreview(activeToken, mainBotSettings.tokenLast4),
    lastError: mainBotLastError || undefined,
    presence: mainBotSettings.presence,
  };
}

async function sendVipAuditDiscordLog(guildId: string, text: string): Promise<void> {
  const client = resolveGuildBotClient(guildId);
  if (!client?.isReady()) return;
  const cfg = getOrCreateGuildConfig(guildId);
  const channelId = cfg.membership?.vipLogChannelId || cfg.logChannelId;
  if (!isValidSnowflake(channelId)) return;
  const guild = await client.guilds.fetch(guildId).catch(() => null);
  if (!guild) return;
  const ch = guild.channels.cache.get(channelId) || (await guild.channels.fetch(channelId).catch(() => null));
  if (ch && ch.isTextBased()) {
    await ch.send({ content: text }).catch(() => undefined);
  }
}

async function assignVipRoleForOrder(order: MembershipOrder): Promise<{ ok: boolean; error?: string }> {
  if (order.kind !== 'server_vip' || !isValidSnowflake(order.discordRoleId)) {
    return { ok: false, error: 'الرتبة غير محددة في الباقة' };
  }
  const client = resolveGuildBotClient(order.guildId);
  if (!client?.isReady()) {
    return { ok: false, error: 'البوت غير متصل بالديسكورد حالياً' };
  }
  const guild = await client.guilds.fetch(order.guildId).catch(() => null);
  if (!guild) {
    return { ok: false, error: 'السيرفر غير موجود ضمن صلاحيات البوت' };
  }
  const member = await guild.members.fetch(order.buyerDiscordId).catch(() => null);
  if (!member) {
    return { ok: false, error: 'العضو غير متواجد داخل السيرفر حالياً' };
  }
  const role = guild.roles.cache.get(order.discordRoleId) || (await guild.roles.fetch(order.discordRoleId).catch(() => null));
  if (!role) {
    return { ok: false, error: 'الرتبة المربوطة غير موجودة في السيرفر' };
  }
  try {
    await member.roles.add(role, `Zyro VIP Membership (${order.packageName})`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'تعذر إعطاء الرتبة (تحقق من ترتيب رتبة البوت)',
    };
  }
}

async function removeVipRoleForOrder(order: MembershipOrder): Promise<void> {
  if (order.kind !== 'server_vip' || !isValidSnowflake(order.discordRoleId)) return;
  const client = resolveGuildBotClient(order.guildId);
  if (!client?.isReady()) return;
  const guild = await client.guilds.fetch(order.guildId).catch(() => null);
  if (!guild) return;
  const member = await guild.members.fetch(order.buyerDiscordId).catch(() => null);
  if (!member) return;
  if (member.roles.cache.has(order.discordRoleId)) {
    await member.roles.remove(order.discordRoleId, `Zyro VIP Expired (${order.packageName})`).catch(() => undefined);
  }
}

async function sweepExpiredMemberships(): Promise<void> {
  const now = Date.now();
  let ordersChanged = false;
  for (const [id, order] of membershipOrders.entries()) {
    if (order.status === 'paid' && order.expiresAt && Date.parse(order.expiresAt) <= now) {
      order.status = 'expired';
      membershipOrders.set(id, order);
      ordersChanged = true;
      if (order.kind === 'server_vip') {
        await removeVipRoleForOrder(order);
        await sendVipAuditDiscordLog(
          order.guildId,
          `⏱️ انتهت مدة عضوية **${order.packageName}** للعضو <@${order.buyerDiscordId}> وتم سحب الرتبة تلقائياً.`
        );
        broadcastEvent({
          id: `evt_${Date.now()}`,
          guildId: order.guildId,
          eventType: 'VIP_EXPIRED',
          actor: order.buyerUsername,
          details: `انتهت مدة باقة ${order.packageName} للعضو ${order.buyerUsername}`,
          severity: 'warning',
          createdAt: new Date().toISOString(),
        });
      }
    }
  }
  if (ordersChanged) persistMembershipOrders();

  let licensesChanged = false;
  for (const [gid, lic] of proLicenses.entries()) {
    if (lic.active && lic.expiresAt && Date.parse(lic.expiresAt) <= now) {
      proLicenses.set(gid, {
        guildId: gid,
        active: false,
        planId: 'free',
        planNameAr: 'الباقة المجانية',
        planNameEn: 'Free Plan',
        activatedAt: null,
        expiresAt: null,
        lastOrderId: lic.lastOrderId,
      });
      licensesChanged = true;
    }
  }
  if (licensesChanged) persistProLicenses();
}

function economyKey(guildId: string, userId: string): string {
  return `${guildId}:${userId}`;
}

function xpRequiredForLevel(level: number): number {
  return 100 + level * 55 + Math.floor(level * level * 5);
}

function computeLevelProgress(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressRatio: number;
} {
  let xpLeft = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 0;
  while (level < 500) {
    const req = xpRequiredForLevel(level);
    if (xpLeft < req) {
      return {
        level,
        xpIntoLevel: xpLeft,
        xpNeededForNext: req,
        progressRatio: req > 0 ? Math.min(1, Math.max(0, xpLeft / req)) : 0,
      };
    }
    xpLeft -= req;
    level += 1;
  }
  return { level, xpIntoLevel: xpLeft, xpNeededForNext: xpRequiredForLevel(level), progressRatio: 1 };
}

function getOrCreateMemberEconomy(
  guildId: string,
  user: { id: string; username: string; globalName: string; avatarUrl?: string }
): MemberEconomyRecord {
  const key = economyKey(guildId, user.id);
  const existing = memberEconomy.get(key);
  if (existing) {
    existing.username = user.username || existing.username;
    existing.globalName = user.globalName || existing.globalName;
    if (user.avatarUrl) existing.avatarUrl = user.avatarUrl;
    return existing;
  }
  const created: MemberEconomyRecord = {
    guildId,
    userId: user.id,
    username: user.username,
    globalName: user.globalName || user.username,
    avatarUrl: user.avatarUrl,
    xp: 0,
    level: 0,
    totalMessages: 0,
    voiceMinutes: 0,
    credits: 0,
    updatedAt: new Date().toISOString(),
  };
  memberEconomy.set(key, created);
  return created;
}

function getGuildEconomyList(guildId: string): MemberEconomyRecord[] {
  const out: MemberEconomyRecord[] = [];
  for (const rec of memberEconomy.values()) {
    if (rec.guildId === guildId) out.push(rec);
  }
  return out;
}

function recordCreditTransaction(input: Omit<CreditTransactionRecord, 'id' | 'createdAt'>): CreditTransactionRecord {
  const tx: CreditTransactionRecord = {
    ...input,
    id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  creditTransactions.unshift(tx);
  if (creditTransactions.length > 3000) {
    creditTransactions = creditTransactions.slice(0, 3000);
  }
  persistCreditTransactions();
  return tx;
}

async function sendCreditsAuditDiscordLog(guild: Guild, cfg: GuildConfig, text: string): Promise<void> {
  const channelId = cfg.credits?.logChannelId || cfg.logChannelId;
  if (!isValidSnowflake(channelId)) return;
  const ch = guild.channels.cache.get(channelId) || (await guild.channels.fetch(channelId).catch(() => null));
  if (ch && ch.isTextBased()) {
    await ch.send({ content: text }).catch(() => undefined);
  }
}

async function awardMemberXp(opts: {
  guild: Guild;
  member: GuildMember;
  cfg: GuildConfig;
  xpDelta: number;
  addMessages?: number;
  addVoiceMinutes?: number;
}): Promise<void> {
  const { guild, member, cfg, xpDelta, addMessages = 0, addVoiceMinutes = 0 } = opts;
  const rec = getOrCreateMemberEconomy(guild.id, {
    id: member.id,
    username: member.user.username,
    globalName: member.displayName || member.user.globalName || member.user.username,
    avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
  });

  const oldLevel = computeLevelProgress(rec.xp).level;
  rec.xp = Math.max(0, rec.xp + Math.max(0, Math.floor(xpDelta)));
  rec.totalMessages += addMessages;
  rec.voiceMinutes += addVoiceMinutes;
  const nextProg = computeLevelProgress(rec.xp);
  rec.level = nextProg.level;
  rec.updatedAt = new Date().toISOString();

  memberEconomy.set(economyKey(guild.id, member.id), rec);
  persistMemberEconomy();

  if (nextProg.level > oldLevel) {
    // 1. Apply Role Rewards if configured
    const rewards = (cfg.levels?.roleRewards || [])
      .filter((r) => isValidSnowflake(r.roleId) && r.level > 0)
      .sort((a, b) => a.level - b.level);
    const unlocked = rewards.filter((r) => r.level <= nextProg.level);
    if (unlocked.length > 0) {
      if (cfg.levels?.stackRoleRewards !== false) {
        for (const rew of unlocked) {
          if (!member.roles.cache.has(rew.roleId)) {
            await member.roles.add(rew.roleId, `Zyro Level ${nextProg.level} Reward`).catch(() => undefined);
          }
        }
      } else {
        const highest = unlocked[unlocked.length - 1];
        for (const rew of rewards) {
          if (rew.roleId !== highest.roleId && member.roles.cache.has(rew.roleId)) {
            await member.roles.remove(rew.roleId, `Zyro Level ${nextProg.level} Upgrade`).catch(() => undefined);
          }
        }
        if (!member.roles.cache.has(highest.roleId)) {
          await member.roles.add(highest.roleId, `Zyro Level ${nextProg.level} Reward`).catch(() => undefined);
        }
      }
    }

    // 2. Mention user inside dedicated Level-Up Notification Channel
    const targetChannelId = cfg.levels?.levelUpChannelId;
    if (isValidSnowflake(targetChannelId)) {
      const ch =
        guild.channels.cache.get(targetChannelId) ||
        (await guild.channels.fetch(targetChannelId).catch(() => null));
      if (ch && ch.isTextBased()) {
        const rawTpl =
          cfg.levels?.levelUpMessage?.trim() ||
          '🎉 مبروك {user}! ارتقيت إلى **المستوى {level}** بتفاعلك في السيرفر!';
        const formatted = rawTpl
          .replace(/\{user\}/g, `<@${member.id}>`)
          .replace(/\{level\}/g, String(nextProg.level))
          .replace(/\{oldLevel\}/g, String(oldLevel))
          .replace(/\{xp\}/g, rec.xp.toLocaleString('en-US'))
          .replace(/\{voiceMinutes\}/g, String(rec.voiceMinutes))
          .replace(/\{messages\}/g, String(rec.totalMessages))
          .replace(/\{server\}/g, guild.name);
        const contentWithMention = formatted.includes(`<@${member.id}>`)
          ? formatted
          : `<@${member.id}> ${formatted}`;

        const accentInt = parseInt((cfg.levels?.cardAccentColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
        const embed = new EmbedBuilder()
          .setColor(accentInt)
          .setAuthor({
            name: `${rec.globalName} — Level Up!`,
            iconURL: member.user.displayAvatarURL({ extension: 'png', size: 128 }),
          })
          .setDescription(contentWithMention)
          .setFooter({ text: `Level ${oldLevel} → Level ${nextProg.level} · ${rec.xp.toLocaleString('en-US')} XP` });

        await ch
          .send({
            content: `<@${member.id}>`,
            embeds: [embed],
            allowedMentions: { users: [member.id] },
          })
          .catch(() => undefined);
      }
    }

    broadcastEvent({
      id: `evt_${Date.now()}`,
      guildId: guild.id,
      eventType: 'LEVEL_UP',
      actor: rec.username,
      details: `ارتفع مستوى ${rec.globalName} من ${oldLevel} إلى المستوى ${nextProg.level}`,
      severity: 'info',
      createdAt: new Date().toISOString(),
    });
  }
}

async function executeMemberCreditTransfer(opts: {
  guild: Guild;
  cfg: GuildConfig;
  senderUser: User;
  senderDisplay: string;
  recipientUser: User;
  recipientDisplay: string;
  amount: number;
}): Promise<{ ok: boolean; message: string }> {
  const { guild, cfg, senderUser, senderDisplay, recipientUser, recipientDisplay, amount } = opts;
  const currency = cfg.credits?.currencyName || 'كوينز';
  const minAmount = Math.max(1, Math.floor(Number(cfg.credits?.minTransferAmount) || 1));

  if (recipientUser.bot) {
    return { ok: false, message: 'لا يمكن تحويل الرصيد إلى بوت.' };
  }
  if (recipientUser.id === senderUser.id) {
    return { ok: false, message: 'لا يمكنك التحويل لنفسك.' };
  }
  if (!Number.isFinite(amount) || amount < minAmount) {
    return { ok: false, message: `أقل مبلغ مسموح للتحويل هو **${minAmount} ${currency}**.` };
  }

  const senderRec = getOrCreateMemberEconomy(guild.id, {
    id: senderUser.id,
    username: senderUser.username,
    globalName: senderDisplay,
    avatarUrl: senderUser.displayAvatarURL({ extension: 'png', size: 256 }),
  });

  if (senderRec.credits < amount) {
    return {
      ok: false,
      message: `رصيدك غير كافٍ. رصيدك الحالي: **${senderRec.credits.toLocaleString('en-US')} ${currency}**.`,
    };
  }

  const recipientRec = getOrCreateMemberEconomy(guild.id, {
    id: recipientUser.id,
    username: recipientUser.username,
    globalName: recipientDisplay,
    avatarUrl: recipientUser.displayAvatarURL({ extension: 'png', size: 256 }),
  });

  const taxPercent = Math.min(50, Math.max(0, Number(cfg.credits?.transferTaxPercent) || 0));
  const taxAmount = taxPercent > 0 ? Math.floor((amount * taxPercent) / 100) : 0;
  const netReceived = Math.max(1, amount - taxAmount);

  senderRec.credits -= amount;
  senderRec.updatedAt = new Date().toISOString();
  recipientRec.credits += netReceived;
  recipientRec.updatedAt = new Date().toISOString();

  memberEconomy.set(economyKey(guild.id, senderUser.id), senderRec);
  memberEconomy.set(economyKey(guild.id, recipientUser.id), recipientRec);
  persistMemberEconomy();

  recordCreditTransaction({
    guildId: guild.id,
    type: 'transfer',
    actorId: senderUser.id,
    actorName: senderRec.globalName,
    targetId: recipientUser.id,
    targetName: recipientRec.globalName,
    amount: netReceived,
    taxAmount,
    reason: `تحويل من عضو لعضو`,
  });

  await sendCreditsAuditDiscordLog(
    guild,
    cfg,
    `💸 تحويل رصيد: <@${senderUser.id}> حوّل **${netReceived.toLocaleString('en-US')} ${currency}** إلى <@${recipientUser.id}>${taxAmount > 0 ? ` (ضريبة ${taxAmount})` : ''}`
  );

  broadcastEvent({
    id: `evt_${Date.now()}`,
    guildId: guild.id,
    eventType: 'CREDIT_TRANSFER',
    actor: senderUser.username,
    target: recipientUser.username,
    details: `تحويل ${netReceived} ${currency} من ${senderRec.globalName} إلى ${recipientRec.globalName}`,
    severity: 'info',
    createdAt: new Date().toISOString(),
  });

  return {
    ok: true,
    message: `✅ تم تحويل **${netReceived.toLocaleString('en-US')} ${currency}** إلى <@${recipientUser.id}> بنجاح.${taxAmount > 0 ? ` (الضريبة: ${taxAmount})` : ''} · رصيدك المتبقي: **${senderRec.credits.toLocaleString('en-US')} ${currency}**`,
  };
}

async function renderMemberStatsCard(opts: {
  guild: Guild | null;
  cfg: GuildConfig;
  rec: MemberEconomyRecord;
  avatarUrl?: string | null;
}): Promise<Buffer> {
  const { guild, cfg, rec, avatarUrl } = opts;
  const width = 940;
  const height = 350;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const accentHex =
    cfg.credits?.cardThemeColor || cfg.levels?.cardAccentColor || '#7C3AED';
  const currencyName = cfg.credits?.currencyName || 'كوينز';
  const prog = computeLevelProgress(rec.xp);

  // Compute ranks inside guild
  const guildMembers = getGuildEconomyList(rec.guildId);
  const sortedByXp = [...guildMembers].sort((a, b) => b.xp - a.xp);
  const xpRankIdx = sortedByXp.findIndex((m) => m.userId === rec.userId);
  const xpRank = xpRankIdx >= 0 ? xpRankIdx + 1 : 1;

  // Optional custom background
  const bgUrl = (cfg.credits?.cardBackgroundUrl || cfg.levels?.cardBackgroundUrl || '').trim();
  const bgPath = bgUrl ? resolveLocalBannerPath(bgUrl) : null;
  const bgSource = bgPath || (/^https?:\/\//i.test(bgUrl) ? bgUrl : null);
  let bgImg: Awaited<ReturnType<typeof loadImage>> | null = null;
  if (bgSource) {
    bgImg = await loadImage(bgSource).catch(() => null);
  }

  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, width, height);
    ctx.fillStyle = 'rgba(8, 7, 15, 0.78)';
    ctx.fillRect(0, 0, width, height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#090711');
    grad.addColorStop(0.55, '#130F24');
    grad.addColorStop(1, '#1A1134');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle radial highlight top-left
    const rad = ctx.createRadialGradient(130, 120, 10, 130, 120, 260);
    rad.addColorStop(0, `${accentHex}38`);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // Outer card frame
  ctx.save();
  roundRect(14, 14, width - 28, height - 28, 22);
  ctx.strokeStyle = `${accentHex}66`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Avatar circle (left side)
  const avatarDiam = 136;
  const avatarX = 52;
  const avatarY = 58;
  const avatarCx = avatarX + avatarDiam / 2;
  const avatarCy = avatarY + avatarDiam / 2;

  let avatarImg: Awaited<ReturnType<typeof loadImage>> | null = null;
  const avUrl = avatarUrl || rec.avatarUrl;
  if (avUrl && isSafeHttpUrl(avUrl)) {
    try {
      const res = await fetch(avUrl);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        avatarImg = await loadImage(buf);
      }
    } catch {
      avatarImg = null;
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarDiam / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, avatarX, avatarY, avatarDiam, avatarDiam);
  } else {
    ctx.fillStyle = accentHex;
    ctx.fillRect(avatarX, avatarY, avatarDiam, avatarDiam);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px "Noto Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((rec.globalName || 'Z').slice(0, 1).toUpperCase(), avatarCx, avatarCy);
  }
  ctx.restore();

  // Avatar border ring
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarDiam / 2 + 2, 0, Math.PI * 2);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Rank badge under avatar
  ctx.save();
  roundRect(avatarCx - 44, avatarY + avatarDiam - 14, 88, 28, 14);
  ctx.fillStyle = accentHex;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px "JetBrains Mono", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`RANK #${xpRank}`, avatarCx, avatarY + avatarDiam);
  ctx.restore();

  // Member Header (right of avatar)
  const contentX = 224;
  const contentRight = width - 48;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px "Noto Sans Arabic", "Noto Sans", sans-serif';
  const displayName = (rec.globalName || rec.username || 'Member').slice(0, 24);
  ctx.fillText(displayName, contentX, 50);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 17px "JetBrains Mono", "Noto Sans", sans-serif';
  ctx.fillText(`@${rec.username}`, contentX, 94);

  // Server name top-right
  ctx.textAlign = 'right';
  ctx.fillStyle = '#C4B5FD';
  ctx.font = '600 16px "Noto Sans Arabic", "Noto Sans", sans-serif';
  ctx.fillText((guild?.name || cfg.name || 'Zyro Server').slice(0, 26), contentRight, 54);

  // 3 Stat Boxes
  const boxTop = 132;
  const boxHeight = 104;
  const gap = 16;
  const totalBoxWidth = contentRight - contentX;
  const boxW = Math.floor((totalBoxWidth - gap * 2) / 3);

  const statCards = [
    {
      label: 'المستوى · LEVEL',
      value: `Lv. ${prog.level}`,
      sub: `${rec.xp.toLocaleString('en-US')} XP`,
      color: '#C4B5FD',
    },
    {
      label: `الرصيد · ${currencyName}`,
      value: rec.credits.toLocaleString('en-US'),
      sub: currencyName,
      color: '#34D399',
    },
    {
      label: 'التفاعل · ACTIVITY',
      value: `${rec.totalMessages.toLocaleString('en-US')} msg`,
      sub: `${Math.floor(rec.voiceMinutes / 60)}h ${rec.voiceMinutes % 60}m voice`,
      color: '#F8FAFC',
    },
  ];

  statCards.forEach((st, idx) => {
    const bx = contentX + idx * (boxW + gap);
    ctx.save();
    roundRect(bx, boxTop, boxW, boxHeight, 14);
    ctx.fillStyle = 'rgba(18, 16, 30, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 13px "Noto Sans Arabic", "Noto Sans", sans-serif';
    ctx.fillText(st.label, bx + 16, boxTop + 14);

    ctx.fillStyle = st.color;
    ctx.font = 'bold 26px "JetBrains Mono", "Noto Sans", sans-serif';
    ctx.fillText(st.value, bx + 16, boxTop + 40);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 13px "Noto Sans Arabic", "JetBrains Mono", sans-serif';
    ctx.fillText(st.sub, bx + 16, boxTop + 74);
  });

  // XP Progress Bar
  const barX = contentX;
  const barY = 278;
  const barW = totalBoxWidth;
  const barH = 18;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 14px "JetBrains Mono", "Noto Sans", sans-serif';
  ctx.fillText(`XP ${prog.xpIntoLevel.toLocaleString('en-US')} / ${prog.xpNeededForNext.toLocaleString('en-US')}`, barX, barY - 8);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#A78BFA';
  ctx.fillText(`${Math.round(prog.progressRatio * 100)}%`, barX + barW, barY - 8);

  ctx.save();
  roundRect(barX, barY, barW, barH, 9);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.clip();

  const fillW = Math.max(barH, Math.round(barW * prog.progressRatio));
  if (prog.progressRatio > 0) {
    const pGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
    pGrad.addColorStop(0, accentHex);
    pGrad.addColorStop(1, '#A78BFA');
    ctx.fillStyle = pGrad;
    ctx.fillRect(barX, barY, fillW, barH);
  }
  ctx.restore();

  return canvas.toBuffer('image/png');
}

async function sweepVoiceXp(): Promise<void> {
  const seenGuilds = new Set<string>();
  const allClients: Client[] = [];
  if (discordClient?.isReady()) allClients.push(discordClient);
  for (const c of customBotClients.values()) {
    if (c.isReady()) allClients.push(c);
  }

  for (const client of allClients) {
    for (const guild of client.guilds.cache.values()) {
      if (seenGuilds.has(guild.id)) continue;
      if (resolveGuildBotClient(guild.id) !== client) continue;
      seenGuilds.add(guild.id);

      const cfg = getOrCreateGuildConfig(guild.id, guild.name);
      if (!cfg.levels?.enabled) continue;
      const xpPerMin = Math.max(1, Math.min(500, Number(cfg.levels.xpPerVoiceMinute) || 10));

      for (const vs of guild.voiceStates.cache.values()) {
        if (!vs.channelId || vs.channelId === guild.afkChannelId) continue;
        if ((cfg.levels.ignoredChannelIds || []).includes(vs.channelId)) continue;
        const member = vs.member;
        if (!member || member.user.bot) continue;
        if ((cfg.levels.ignoredRoleIds || []).some((rid) => member.roles.cache.has(rid))) continue;

        await awardMemberXp({
          guild,
          member,
          cfg,
          xpDelta: xpPerMin,
          addVoiceMinutes: 1,
        }).catch(() => undefined);
      }
    }
  }
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());

  app.use(express.json({ limit: '16mb' }));

  void bootDiscordBot();
  bootAllCustomBots();
  setInterval(() => {
    void sweepExpiredMemberships().catch(() => undefined);
    void sweepVoiceXp().catch(() => undefined);
  }, 60 * 1000);

  // Serve uploaded ticket banners safely
  app.get('/uploads/banners/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif)$/.test(filename)) {
      res.status(400).end();
      return;
    }
    const target = path.resolve(BANNERS_DIR, filename);
    if (!target.startsWith(BANNERS_DIR + path.sep) || !fs.existsSync(target)) {
      res.status(404).end();
      return;
    }
    res.sendFile(target);
  });

  // General authenticated image upload (used for Custom Bot / Main Bot avatars)
  app.post('/api/uploads/image', requireAuth, (req: AuthedRequest, res: Response) => {
    const { dataUrl } = req.body as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'بيانات الصورة مفقودة.' });
      return;
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة. استخدم PNG أو JPG أو WEBP أو GIF.' });
      return;
    }
    const mimeExt = match[1].toLowerCase();
    const ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
    const cleanBase64 = match[2].replace(/\s+/g, '');
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم الصورة يتجاوز الحد الأقصى (8 ميجابايت).' });
      return;
    }
    const filename = `avatar_${req.authData!.user.id}_${Date.now()}.${ext}`;
    const target = path.resolve(BANNERS_DIR, filename);
    if (!target.startsWith(BANNERS_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار الملف غير صالح.' });
      return;
    }
    fs.writeFileSync(target, buf);
    res.json({ url: `/uploads/banners/${filename}` });
  });

  // Restore locally uploaded images from browser localStorage cache after ephemeral container restart
  app.post('/api/media/ensure', requireAuth, (req: AuthedRequest, res: Response) => {
    const items = Array.isArray((req.body as { files?: unknown[] })?.files)
      ? ((req.body as { files: Array<{ filename?: string; dataUrl?: string }> }).files || []).slice(0, 40)
      : [];
    const restored: string[] = [];
    for (const item of items) {
      const fn = typeof item.filename === 'string' ? item.filename.trim() : '';
      const dataUrl = typeof item.dataUrl === 'string' ? item.dataUrl : '';
      if (!/^[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif)$/.test(fn)) continue;
      const target = path.resolve(BANNERS_DIR, fn);
      if (!target.startsWith(BANNERS_DIR + path.sep)) continue;
      if (fs.existsSync(target)) continue;
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) continue;
      const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buf.length === 0 || buf.length > 8 * 1024 * 1024) continue;
      fs.writeFileSync(target, buf);
      restored.push(`/uploads/banners/${fn}`);
    }
    res.json({ ok: true, restored });
  });

  // --- Auth & Discord OAuth2 Routes ---
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const token = extractToken(req);
    const parsed = verifySessionToken(token);
    const stored = parsed ? sessionStore.get(parsed.sid) : undefined;
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const baseUrl = resolveBaseUrl(reqOrigin);
    const userPayload = stored
      ? {
          ...stored.user,
          isSiteOwner: isSiteOwnerUser(stored.user),
          roleName: isSiteOwnerUser(stored.user) ? 'Site Owner' : stored.user.roleName || 'Administrator',
        }
      : null;
    res.json({
      authenticated: Boolean(stored),
      token: stored && parsed ? signSessionToken(parsed.sid) : undefined,
      user: userPayload,
      discordOAuthConfigured: Boolean(
        process.env.DISCORD_CLIENT_ID?.trim() && process.env.DISCORD_CLIENT_SECRET?.trim()
      ),
      discordBotConfigured: Boolean(getActiveMainBotToken()),
      callbackUrl: `${baseUrl}/auth/discord/callback`,
    });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
    const token = extractToken(req);
    const parsed = verifySessionToken(token);
    if (parsed) {
      sessionStore.delete(parsed.sid);
      persistSessions();
    }
    const isSecure = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.clearCookie('zyro_session', {
      httpOnly: true,
      secure: isSecure,
      sameSite: isSecure ? 'none' : 'lax',
      ...(isSecure ? { partitioned: true } : {}),
      path: '/',
    });
    res.json({ ok: true });
  });

  app.post('/api/auth/session-cookie', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!req.sessionId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const freshToken = signSessionToken(req.sessionId);
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    setSessionCookie(req, res, freshToken, reqOrigin);
    res.json({ ok: true, token: freshToken });
  });

  app.get('/api/auth/discord/url', (req: Request, res: Response) => {
    const clientId = process.env.DISCORD_CLIENT_ID?.trim();
    const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
    const reqOrigin = typeof req.query.origin === 'string' ? req.query.origin : undefined;
    const baseUrl = resolveBaseUrl(reqOrigin);
    const redirectUri = `${baseUrl}/auth/discord/callback`;

    if (!clientId || !clientSecret) {
      res.json({ configured: false, redirectUri });
      return;
    }

    cleanupExpiredPendingOAuth();
    const nonce = crypto.randomBytes(16).toString('hex');
    const pollSecret = crypto.randomBytes(24).toString('hex');
    pendingOAuthFlows.set(nonce, {
      pollSecretHash: hashSecret(pollSecret),
      origin: baseUrl,
      createdAt: Date.now(),
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify guilds',
      state: signOAuthState(baseUrl, nonce),
    });

    res.json({
      configured: true,
      redirectUri,
      nonce,
      pollSecret,
      url: `https://discord.com/oauth2/authorize?${params.toString()}`,
    });
  });

  app.post('/api/auth/discord/poll', (req: Request, res: Response) => {
    const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce.trim() : '';
    const pollSecret = typeof req.body?.pollSecret === 'string' ? req.body.pollSecret.trim() : '';
    if (!nonce || !pollSecret) {
      res.status(400).json({ status: 'invalid' });
      return;
    }
    const pending = pendingOAuthFlows.get(nonce);
    if (!pending || Date.now() - pending.createdAt > 10 * 60 * 1000) {
      if (pending) pendingOAuthFlows.delete(nonce);
      res.json({ status: 'expired' });
      return;
    }
    const candidateHash = Buffer.from(hashSecret(pollSecret), 'hex');
    const storedHash = Buffer.from(pending.pollSecretHash, 'hex');
    if (candidateHash.length !== storedHash.length || !crypto.timingSafeEqual(candidateHash, storedHash)) {
      res.status(403).json({ status: 'forbidden' });
      return;
    }
    if (!pending.sessionToken || !pending.user) {
      res.json({ status: 'pending' });
      return;
    }

    const { sessionToken, user } = pending;
    pendingOAuthFlows.delete(nonce);
    setSessionCookie(req, res, sessionToken, pending.origin);
    res.json({ status: 'authenticated', token: sessionToken, user });
  });

  const discordCallbackHandler = async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const stateStr = typeof req.query.state === 'string' ? req.query.state : undefined;
    const stateData = verifyOAuthState(stateStr);
    const baseUrl = resolveBaseUrl(stateData?.origin);
    const redirectUri = `${baseUrl}/auth/discord/callback`;

    const clientId = process.env.DISCORD_CLIENT_ID?.trim();
    const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();

    if (!code || !clientId || !clientSecret) {
      res
        .status(400)
        .send(
          '<html><body style="background:#08070F;color:#F87171;font-family:sans-serif;padding:2rem;">Missing OAuth code or Discord credentials.</body></html>'
        );
      return;
    }

    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      });

      if (!tokenRes.ok) {
        const errBody = await tokenRes.text();
        res
          .status(400)
          .send(
            `<html><body style="background:#08070F;color:#F87171;font-family:sans-serif;padding:2rem;">Discord OAuth failed: ${errBody.replace(/</g, '&lt;')}</body></html>`
          );
        return;
      }

      const tokenData = (await tokenRes.json()) as { access_token: string };
      const [meRes, guildsRes] = await Promise.all([
        fetch('https://discord.com/api/users/@me', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }),
        fetch('https://discord.com/api/users/@me/guilds', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }),
      ]);

      const me = (await meRes.json()) as { id: string; username: string; global_name?: string; avatar?: string };
      const rawGuilds = guildsRes.ok
        ? ((await guildsRes.json()) as Array<{
            id: string;
            name: string;
            icon?: string | null;
            owner?: boolean;
            permissions?: string;
          }>)
        : [];

      const adminGuilds = rawGuilds.filter(
        (g) => Boolean(g.owner) || (BigInt(g.permissions || '0') & BigInt(0x8)) === BigInt(0x8)
      );

      const owner = isSiteOwnerUser({ username: me.username });
      const sid = crypto.randomBytes(24).toString('hex');
      const authData: StoredDiscordAuth = {
        accessToken: tokenData.access_token,
        user: {
          id: me.id,
          username: me.username,
          globalName: me.global_name || me.username,
          avatarUrl: me.avatar ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png` : undefined,
          roleName: owner ? 'Site Owner' : 'Administrator',
          isSiteOwner: owner,
        },
        adminGuildIds: adminGuilds.map((g) => g.id),
        adminGuildsRaw: adminGuilds.map((g) => ({ id: g.id, name: g.name, icon: g.icon })),
        updatedAt: new Date().toISOString(),
      };
      sessionStore.set(sid, authData);
      persistSessions();

      const sessionToken = signSessionToken(sid);
      setSessionCookie(req, res, sessionToken, baseUrl);

      if (stateData?.nonce && pendingOAuthFlows.has(stateData.nonce)) {
        const pending = pendingOAuthFlows.get(stateData.nonce)!;
        pending.sessionToken = sessionToken;
        pending.user = authData.user;
      }

      const safeJson = JSON.stringify({
        type: 'OAUTH_AUTH_SUCCESS',
        token: sessionToken,
        user: authData.user,
      }).replace(/</g, '\\u003c');
      const safeWakeupJson = JSON.stringify({
        type: 'OAUTH_AUTH_WAKEUP',
        nonce: stateData?.nonce || '',
      }).replace(/</g, '\\u003c');
      const fallbackUrl = `${baseUrl}/#zyro_token=${encodeURIComponent(sessionToken)}`;
      const safeFallbackJson = JSON.stringify(fallbackUrl).replace(/</g, '\\u003c');
      const safeBaseOriginJson = JSON.stringify(baseUrl).replace(/</g, '\\u003c');

      res.send(`<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Zyro</title>
  </head>
  <body style="background:#08070F;color:#E2E8F0;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;min-height:100dvh;margin:0;padding:24px;text-align:center;">
    <div style="width:48px;height:48px;border-radius:9999px;background:rgba(16,185,129,0.16);border:1px solid rgba(16,185,129,0.45);display:flex;align-items:center;justify-content:center;color:#34D399;font-size:22px;">✓</div>
    <p id="zyro-status" style="margin:0;font-size:16px;font-weight:600;">تم ربط حسابك بديسكورد بنجاح</p>
    <p id="zyro-sub" style="margin:0;font-size:13px;color:#94A3B8;max-width:340px;line-height:1.6;">يمكنك إغلاق هذه النافذة والعودة إلى صفحة الموقع — تم تسجيل دخولك تلقائياً.</p>
    <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:6px;">
      <button id="zyro-close" type="button" onclick="window.close()" style="padding:10px 18px;border-radius:10px;border:none;background:#7C3AED;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">إغلاق والعودة للموقع</button>
      <a id="zyro-continue" href="${fallbackUrl.replace(/"/g, '&quot;')}" style="padding:10px 16px;border-radius:10px;border:1px solid rgba(167,139,250,0.35);color:#C4B5FD;font-size:13px;text-decoration:none;">المتابعة هنا</a>
    </div>
    <script>
      (function() {
        var payload = ${safeJson};
        var wakeup = ${safeWakeupJson};
        var targetUrl = ${safeFallbackJson};
        var targetOrigin = ${safeBaseOriginJson};
        var hasOpener = false;
        try {
          if (window.opener && !window.opener.closed) {
            hasOpener = true;
            try { window.opener.postMessage(payload, targetOrigin); } catch (e) {}
            try { window.opener.postMessage(wakeup, '*'); } catch (e) {}
            window.close();
          }
        } catch (e) {}
        var isPopupContext = hasOpener || window.name === 'zyro_discord_oauth';
        if (!isPopupContext) {
          document.getElementById('zyro-sub').textContent = 'جاري تحويلك للموقع الآن...';
          setTimeout(function() {
            window.location.replace(targetUrl);
          }, 150);
        }
      })();
    </script>
  </body>
</html>`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OAuth error';
      res
        .status(500)
        .send(
          `<html><body style="background:#08070F;color:#F87171;font-family:sans-serif;padding:2rem;">${msg.replace(/</g, '&lt;')}</body></html>`
        );
    }
  };

  app.get(['/auth/discord/callback', '/auth/discord/callback/'], discordCallbackHandler);

  // --- Admin-Filtered Guilds (Site Owner 00.c0 sees all connected servers too) ---
  app.get('/api/discord/guilds', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authData = req.authData!;
    const clientId = process.env.DISCORD_CLIENT_ID?.trim() || '';

    if (req.query.refresh === '1') {
      try {
        const guildsRes = await fetch('https://discord.com/api/users/@me/guilds', {
          headers: { Authorization: `Bearer ${authData.accessToken}` },
        });
        if (guildsRes.ok) {
          const rawGuilds = (await guildsRes.json()) as Array<{
            id: string;
            name: string;
            icon?: string | null;
            owner?: boolean;
            permissions?: string;
          }>;
          const adminGuilds = rawGuilds.filter(
            (g) => Boolean(g.owner) || (BigInt(g.permissions || '0') & BigInt(0x8)) === BigInt(0x8)
          );
          authData.adminGuildIds = adminGuilds.map((g) => g.id);
          authData.adminGuildsRaw = adminGuilds.map((g) => ({ id: g.id, name: g.name, icon: g.icon }));
          authData.updatedAt = new Date().toISOString();
          persistSessions();
        }
      } catch {
        // use cached list
      }
    }

    const botGuilds = await fetchBotGuildIds();
    const seenIds = new Set<string>();
    const guilds: DiscordGuildSummary[] = [];

    for (const g of authData.adminGuildsRaw) {
      seenIds.add(g.id);
      const botEntry = botGuilds.get(g.id);
      const botInGuild = Boolean(botEntry);
      const iconUrl = g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : botEntry?.iconUrl || null;
      const inviteUrl = clientId
        ? `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&scope=bot%20applications.commands&guild_id=${g.id}&disable_guild_select=true`
        : undefined;
      guilds.push({
        id: g.id,
        name: g.name,
        iconUrl,
        memberCount: botEntry?.memberCount,
        botInGuild,
        inviteUrl,
      });
    }

    if (isSiteOwnerUser(authData.user)) {
      for (const [gid, botEntry] of botGuilds.entries()) {
        if (seenIds.has(gid)) continue;
        seenIds.add(gid);
        const cfg = guildConfigs.get(gid);
        guilds.push({
          id: gid,
          name: botEntry.name || cfg?.name || `Server ${gid}`,
          iconUrl: botEntry.iconUrl || null,
          memberCount: botEntry.memberCount,
          botInGuild: true,
        });
      }
    }

    res.json({ guilds });
  });

  // --- Real Guild Channels, Categories & Roles ---
  app.get('/api/discord/guilds/:guildId/resources', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const resources = await fetchGuildResourcesFromDiscord(guildId);
    res.json(resources);
  });

  // --- Guild Customization Config ---
  app.get('/api/discord/guilds/:guildId/config', requireAuth, requireGuildAdmin, (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const meta = req.authData!.adminGuildsRaw.find((g) => g.id === guildId);
    const botClient = resolveGuildBotClient(guildId);
    const botGuildName = botClient?.guilds.cache.get(guildId)?.name;
    const cfg = getOrCreateGuildConfig(guildId, meta?.name || botGuildName || 'Server');
    res.json({ config: cfg });
  });

  app.post('/api/discord/guilds/:guildId/config', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const rawCfg = req.body as Partial<GuildConfig>;
    if (!rawCfg || typeof rawCfg !== 'object' || (rawCfg.guildId && rawCfg.guildId !== guildId)) {
      res.status(400).json({ error: 'Guild ID mismatch.' });
      return;
    }
    const existing = getOrCreateGuildConfig(guildId, rawCfg.name || 'Server');
    const mergedRaw: Partial<GuildConfig> = {
      ...existing,
      ...rawCfg,
      welcomeCard: rawCfg.welcomeCard
        ? { ...createDefaultWelcomeCardLayout(), ...(existing.welcomeCard || {}), ...rawCfg.welcomeCard }
        : existing.welcomeCard,
      autoRole: rawCfg.autoRole
        ? { ...createDefaultAutoRoleSettings(), ...(existing.autoRole || {}), ...rawCfg.autoRole }
        : existing.autoRole,
      tempVoice: rawCfg.tempVoice
        ? { ...createDefaultTempVoiceSettings(), ...(existing.tempVoice || {}), ...rawCfg.tempVoice }
        : existing.tempVoice,
      colors: rawCfg.colors
        ? { ...createDefaultColorsSettings(), ...(existing.colors || {}), ...rawCfg.colors }
        : existing.colors,
      membership: rawCfg.membership
        ? { ...createDefaultMembershipSettings(), ...(existing.membership || {}), ...rawCfg.membership }
        : existing.membership,
      levels: rawCfg.levels
        ? { ...createDefaultLevelsSettings(), ...(existing.levels || {}), ...rawCfg.levels }
        : existing.levels,
      credits: rawCfg.credits
        ? { ...createDefaultCreditsSettings(), ...(existing.credits || {}), ...rawCfg.credits }
        : existing.credits,
      say: rawCfg.say
        ? { ...createDefaultSaySettings(), ...(existing.say || {}), ...rawCfg.say }
        : existing.say,
      rulesPanel: rawCfg.rulesPanel
        ? { ...createDefaultRulesPanelSettings(), ...(existing.rulesPanel || {}), ...rawCfg.rulesPanel }
        : existing.rulesPanel,
      guildId,
      ownerUid: req.authData!.user.id || existing.ownerUid || 'bot',
      createdAt: existing.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    let savedCfg: GuildConfig = mergeGuildConfigWithDefaults(guildId, rawCfg.name || existing.name || 'Server', mergedRaw);
    guildConfigs.set(guildId, savedCfg);
    persistConfigs();

    const activeClient = resolveGuildBotClient(guildId);
    if (savedCfg.colors?.enabled && activeClient?.isReady()) {
      const g = await activeClient.guilds.fetch(guildId).catch(() => null);
      if (g) {
        await syncColorRolesForGuild(g, savedCfg).catch(() => undefined);
        savedCfg = getOrCreateGuildConfig(guildId, g.name);
      }
    }

    await syncGuildSlashCommands(guildId);
    res.json({ ok: true, config: savedCfg });
  });

  // --- AI Welcome Card Image Layout Editor ---
  app.post('/api/discord/guilds/:guildId/ai-welcome-layout', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const { prompt, currentLayout, backgroundUrl } = req.body as {
      prompt?: string;
      currentLayout?: WelcomeCardLayout;
      backgroundUrl?: string;
    };
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'اكتب التعديل المطلوب على صورة الترحيب أولاً.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'مفتاح GEMINI_API_KEY غير متوفر في إعدادات الخادم.' });
      return;
    }

    try {
      const baseLayout: WelcomeCardLayout = {
        ...createDefaultWelcomeCardLayout(),
        ...(currentLayout || {}),
      };
      const targetBg = backgroundUrl || baseLayout.backgroundUrl || '';
      const localBgPath = resolveLocalBannerPath(targetBg);

      const parts: Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (localBgPath) {
        const ext = path.extname(localBgPath).toLowerCase().replace('.', '');
        const mimeType =
          ext === 'jpg' || ext === 'jpeg'
            ? 'image/jpeg'
            : ext === 'webp'
              ? 'image/webp'
              : 'image/png';
        parts.push({
          inlineData: {
            data: fs.readFileSync(localBgPath).toString('base64'),
            mimeType,
          },
        });
      }

      parts.push({
        text: `الإعدادات الحالية لتصميم بطاقة الترحيب (كل الإحداثيات بنسب مئوية 0-100):\n${JSON.stringify(
          {
            avatarX: baseLayout.avatarX,
            avatarY: baseLayout.avatarY,
            avatarSize: baseLayout.avatarSize,
            avatarShape: baseLayout.avatarShape,
            avatarBorderWidth: baseLayout.avatarBorderWidth,
            avatarBorderColor: baseLayout.avatarBorderColor,
            showUsername: baseLayout.showUsername,
            usernameX: baseLayout.usernameX,
            usernameY: baseLayout.usernameY,
            usernameSize: baseLayout.usernameSize,
            usernameColor: baseLayout.usernameColor,
            usernameAlign: baseLayout.usernameAlign,
            showText: baseLayout.showText,
            customText: baseLayout.customText,
            textX: baseLayout.textX,
            textY: baseLayout.textY,
            textSize: baseLayout.textSize,
            textColor: baseLayout.textColor,
            textAlign: baseLayout.textAlign,
          },
          null,
          2
        )}\n\nطلب المستخدم:\n"${prompt.trim()}"`,
      });

      const response = await callGeminiWithRetry(ai, {
        contents: [{ role: 'user', parts }],
        systemInstruction:
          'أنت مصمم جرافيك دقيق لبطاقات الترحيب في ديسكورد. عند وجود صورة مرفقة، تفحّص الإطارات والأماكن الفارغة والدوائر أو المستطيلات المخصصة لصورة الشخص والنص بدقة. عدّل الإحداثيات والنسب المئوية (avatarX, avatarY من 0 إلى 100 حيث 0 يسار/أعلى و100 يمين/أسفل، وavatarSize كنسبة مئوية من ارتفاع الصورة 12..80) والأحجام (usernameSize 16..90, textSize 14..70) والألوان والمحاذاة (left, center, right) حسب طلب المستخدم بدقة عالية. حافظ على أي قيم لم يطلب المستخدم تغييرها.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            avatarX: { type: Type.NUMBER },
            avatarY: { type: Type.NUMBER },
            avatarSize: { type: Type.NUMBER },
            avatarShape: { type: Type.STRING },
            avatarBorderWidth: { type: Type.NUMBER },
            avatarBorderColor: { type: Type.STRING },
            showUsername: { type: Type.BOOLEAN },
            usernameX: { type: Type.NUMBER },
            usernameY: { type: Type.NUMBER },
            usernameSize: { type: Type.NUMBER },
            usernameColor: { type: Type.STRING },
            usernameAlign: { type: Type.STRING },
            showText: { type: Type.BOOLEAN },
            customText: { type: Type.STRING },
            textX: { type: Type.NUMBER },
            textY: { type: Type.NUMBER },
            textSize: { type: Type.NUMBER },
            textColor: { type: Type.STRING },
            textAlign: { type: Type.STRING },
          },
          required: [
            'avatarX',
            'avatarY',
            'avatarSize',
            'usernameX',
            'usernameY',
            'usernameSize',
            'textX',
            'textY',
            'textSize',
          ],
        },
      });

      const parsed = parseGeminiJson<Partial<WelcomeCardLayout>>(response.text);
      const clamp = (v: unknown, min: number, max: number, fallback: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
      };
      const validAlign = (a: unknown, fallback: WelcomeCardLayout['textAlign']) =>
        a === 'left' || a === 'center' || a === 'right' ? a : fallback;

      const updatedLayout: WelcomeCardLayout = {
        ...baseLayout,
        enabled: true,
        backgroundUrl: targetBg,
        avatarX: clamp(parsed.avatarX, 2, 98, baseLayout.avatarX),
        avatarY: clamp(parsed.avatarY, 2, 98, baseLayout.avatarY),
        avatarSize: clamp(parsed.avatarSize, 10, 85, baseLayout.avatarSize),
        avatarShape: parsed.avatarShape === 'rounded' ? 'rounded' : parsed.avatarShape === 'circle' ? 'circle' : baseLayout.avatarShape,
        avatarBorderWidth: clamp(parsed.avatarBorderWidth, 0, 20, baseLayout.avatarBorderWidth),
        avatarBorderColor: parsed.avatarBorderColor || baseLayout.avatarBorderColor,
        showUsername: typeof parsed.showUsername === 'boolean' ? parsed.showUsername : baseLayout.showUsername,
        usernameX: clamp(parsed.usernameX, 2, 98, baseLayout.usernameX),
        usernameY: clamp(parsed.usernameY, 2, 98, baseLayout.usernameY),
        usernameSize: clamp(parsed.usernameSize, 12, 96, baseLayout.usernameSize),
        usernameColor: parsed.usernameColor || baseLayout.usernameColor,
        usernameAlign: validAlign(parsed.usernameAlign, baseLayout.usernameAlign),
        showText: typeof parsed.showText === 'boolean' ? parsed.showText : baseLayout.showText,
        customText: typeof parsed.customText === 'string' && parsed.customText.trim() ? parsed.customText.slice(0, 140) : baseLayout.customText,
        textX: clamp(parsed.textX, 2, 98, baseLayout.textX),
        textY: clamp(parsed.textY, 2, 98, baseLayout.textY),
        textSize: clamp(parsed.textSize, 10, 72, baseLayout.textSize),
        textColor: parsed.textColor || baseLayout.textColor,
        textAlign: validAlign(parsed.textAlign, baseLayout.textAlign),
      };

      res.json({ layout: updatedLayout });
    } catch (err) {
      console.error('ai-welcome-layout error:', err);
      res.status(503).json({ error: formatGeminiError(err) });
    }
  });

  // --- Real PNG Preview for Welcome Card via @napi-rs/canvas ---
  app.post('/api/discord/guilds/:guildId/welcome-preview', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const { layout } = req.body as { layout?: WelcomeCardLayout };
    try {
      const meta = req.authData!.adminGuildsRaw.find((g) => g.id === guildId);
      const user = req.authData!.user;
      const buf = await renderWelcomeCardBuffer(layout, {
        username: user.username,
        displayName: user.globalName || user.username,
        avatarUrl: user.avatarUrl || null,
        serverName: meta?.name || 'Zyro Server',
        memberCount: 250,
      });
      res.json({ imageDataUrl: `data:image/png;base64,${buf.toString('base64')}` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Preview render failed' });
    }
  });

  // --- AI Batch Command Manager via Gemini (Create, Edit/Translate, Delete Multiple Commands at Once) ---
  app.post('/api/discord/guilds/:guildId/ai-command', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const {
      prompt,
      currentCustomCommands,
      enabledCommands,
      commandOverrides,
      prefix,
    } = req.body as {
      prompt?: string;
      currentCustomCommands?: CustomCommand[];
      enabledCommands?: string[];
      commandOverrides?: GuildConfig['commandOverrides'];
      prefix?: string;
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'اكتب المطلوب للذكاء الاصطناعي أولاً.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'مفتاح GEMINI_API_KEY غير متوفر في إعدادات الخادم.' });
      return;
    }

    try {
      const resources = await fetchGuildResourcesFromDiscord(guildId, true).catch(() => ({
        textChannels: [] as DiscordChannelItem[],
        voiceChannels: [] as DiscordChannelItem[],
        categories: [] as DiscordChannelItem[],
        roles: [] as DiscordRoleItem[],
        memberCount: 0,
      }));
      const rolesContext = resources.roles
        .filter((r) => !r.managed)
        .slice(0, 25)
        .map((r) => `${r.name} (id:${r.id})`)
        .join(', ');
      const channelsContext = resources.textChannels
        .slice(0, 25)
        .map((c) => `#${c.name} (id:${c.id})`)
        .join(', ');
      const categoriesContext = resources.categories
        .slice(0, 15)
        .map((c) => `${c.name} (id:${c.id})`)
        .join(', ');

      const storedCfg = getOrCreateGuildConfig(guildId);
      const customList = Array.isArray(currentCustomCommands)
        ? currentCustomCommands
        : storedCfg.customCommands || [];
      const sysEnabled = Array.isArray(enabledCommands)
        ? enabledCommands
        : storedCfg.enabledCommands || [];
      const sysOverrides = commandOverrides || storedCfg.commandOverrides || {};
      const activePrefix = prefix || storedCfg.prefix || '!';

      const customSummary = customList.map((c) => ({
        name: c.name,
        actionType: c.actionType,
        enabled: c.enabled,
      }));

      const systemCommandsInfo = [
        'ban',
        'kick',
        'mute',
        'clear',
        'lock',
        'unlock',
        'role',
        'userinfo',
        'serverinfo',
      ].map((sysName) => ({
        sysName,
        enabled: sysEnabled.includes(sysName),
        customName: sysOverrides[sysName]?.customName || '',
      }));

      const commandItemProperties = {
        name: { type: Type.STRING, description: 'اسم الأمر بدون مسافات وبدون !' },
        description: { type: Type.STRING },
        enabled: { type: Type.BOOLEAN },
        actionType: {
          type: Type.STRING,
          description:
            'reply_text, reply_embed, dm_user, give_role, remove_role, toggle_role, timeout_member, kick_member, ban_member, clear_messages, slowmode, lock_channel, unlock_channel, announce_channel, create_role, create_channel, create_role_and_channel, ai_reply',
        },
        responseTemplate: { type: Type.STRING },
        embedTitle: { type: Type.STRING },
        embedColor: { type: Type.STRING },
        targetRoleId: { type: Type.STRING },
        targetChannelId: { type: Type.STRING },
        targetCategoryId: { type: Type.STRING },
        requiredPermission: { type: Type.STRING },
        durationMinutes: { type: Type.NUMBER },
        amount: { type: Type.NUMBER },
        deleteInvocation: { type: Type.BOOLEAN },
        nameInputMode: { type: Type.STRING },
        namePromptText: { type: Type.STRING },
        defaultTargetName: { type: Type.STRING },
        channelPrivate: { type: Type.BOOLEAN },
        channelReadOnly: { type: Type.BOOLEAN },
        roleColor: { type: Type.STRING },
        assignCreatedRole: { type: Type.BOOLEAN },
      };

      const response = await callGeminiWithRetry(
        ai,
        {
          contents: `الطلب: "${prompt.trim()}"
البادئة: ${activePrefix}
الأوامر المخصصة: ${JSON.stringify(customSummary)}
أوامر النظام: ${JSON.stringify(systemCommandsInfo)}
التصنيفات: ${categoriesContext || '-'}
الرتب: ${rolesContext || '-'}
الرومات: ${channelsContext || '-'}`,
          systemInstruction:
            'أنت مدير أوامر بوت ديسكورد. أعد JSON فقط.\n' +
            '- لحذف جميع الأوامر ("احذف الاوامر" / "امسح الكل" / "احذفهن كلهن"): فعّل deleteAllCustomCommands=true وَ disableAllSystemCommands=true إلا إذا حدد المستخدم "المخصصة فقط" (عندها deleteAllCustomCommands=true فقط) أو "السستم فقط" (عندها disableAllSystemCommands=true فقط).\n' +
            '- لحذف أوامر معينة: أضف أسماءها الحالية في deleteCustomCommandNames أو عطّل أمر النظام عبر updateSystemCommands (enabled=false).\n' +
            '- للإنشاء: createCustomCommands. للتعديل: updateCustomCommands (مع matchName مطابق للاسم الحالي). لتعريب أو تغيير أوامر السستم: updateSystemCommands (sysName من ban,kick,mute,clear,lock,unlock,role,userinfo,serverinfo).\n' +
            '- اجعل الردود قصيرة وطبيعية بدون مقدمات، والأسماء بدون ! أو / أو مسافات. اكتب ملخصاً دقيقاً في summary يطابق ما تم تنفيذه فقط.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              newPrefix: { type: Type.STRING },
              deleteAllCustomCommands: { type: Type.BOOLEAN },
              disableAllSystemCommands: { type: Type.BOOLEAN },
              deleteCustomCommandNames: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              createCustomCommands: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: commandItemProperties,
                  required: ['name', 'actionType', 'responseTemplate'],
                },
              },
              updateCustomCommands: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    matchName: { type: Type.STRING },
                    ...commandItemProperties,
                  },
                  required: ['matchName'],
                },
              },
              updateSystemCommands: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sysName: { type: Type.STRING },
                    enabled: { type: Type.BOOLEAN },
                    customName: { type: Type.STRING },
                    customResponse: { type: Type.STRING },
                    deleteInvocation: { type: Type.BOOLEAN },
                  },
                  required: ['sysName'],
                },
              },
            },
            required: ['summary'],
          },
        },
        { timeoutMs: 12000, maxAttempts: 2 }
      );

      const parsed = parseGeminiJson<{
        summary?: string;
        newPrefix?: string;
        deleteAllCustomCommands?: boolean;
        disableAllSystemCommands?: boolean;
        deleteCustomCommandNames?: string[];
        createCustomCommands?: Array<Partial<CustomCommand>>;
        updateCustomCommands?: Array<Partial<CustomCommand> & { matchName?: string }>;
        updateSystemCommands?: Array<{
          sysName?: string;
          enabled?: boolean;
          customName?: string;
          customResponse?: string;
          deleteInvocation?: boolean;
        }>;
      }>(response.text);

      const validActions: CustomCommandActionType[] = [
        'reply_text',
        'reply_embed',
        'dm_user',
        'give_role',
        'remove_role',
        'toggle_role',
        'timeout_member',
        'kick_member',
        'ban_member',
        'clear_messages',
        'slowmode',
        'lock_channel',
        'unlock_channel',
        'announce_channel',
        'create_role',
        'create_channel',
        'create_role_and_channel',
        'ai_reply',
      ];
      const validPerms: CommandRequiredPermission[] = [
        'none',
        'manage_messages',
        'moderate_members',
        'kick_members',
        'ban_members',
        'manage_roles',
        'manage_channels',
        'administrator',
      ];
      const validNameModes: NameInputMode[] = ['none', 'optional', 'required'];
      const validSysNames = new Set([
        'ban',
        'kick',
        'mute',
        'clear',
        'lock',
        'unlock',
        'role',
        'userinfo',
        'serverinfo',
      ]);

      const normalizeCmdKey = (raw: string) =>
        raw.trim().replace(/^[!/]+/, '').replace(/\s+/g, '_').toLowerCase();

      const cleanCmdName = (raw: string | undefined, fallback: string) =>
        (raw || fallback)
          .trim()
          .replace(/^[!/]+/, '')
          .replace(/\s+/g, '_')
          .slice(0, 32) || fallback;

      const sanitizeNewCommand = (item: Partial<CustomCommand>, idx: number): CustomCommand => ({
        id: `cmd_${Date.now()}_${idx}`,
        name: cleanCmdName(item.name, `cmd_${idx + 1}`),
        description: (item.description || item.name || 'أمر مخصص').slice(0, 140),
        enabled: item.enabled !== false,
        actionType: validActions.includes(item.actionType as CustomCommandActionType)
          ? (item.actionType as CustomCommandActionType)
          : 'reply_text',
        responseTemplate: (item.responseTemplate || 'تم').slice(0, 1500),
        embedTitle: item.embedTitle?.slice(0, 100) || undefined,
        embedColor: item.embedColor || '#7C3AED',
        targetRoleId: item.targetRoleId || undefined,
        targetChannelId: item.targetChannelId || undefined,
        targetCategoryId: item.targetCategoryId || undefined,
        allowedRoleIds: [],
        requiredPermission: validPerms.includes(item.requiredPermission as CommandRequiredPermission)
          ? (item.requiredPermission as CommandRequiredPermission)
          : 'none',
        durationMinutes: item.durationMinutes ? Math.max(1, Number(item.durationMinutes)) : undefined,
        amount: item.amount ? Math.min(100, Math.max(1, Number(item.amount))) : undefined,
        deleteInvocation: Boolean(item.deleteInvocation),
        createdByAi: true,
        nameInputMode: validNameModes.includes(item.nameInputMode as NameInputMode)
          ? (item.nameInputMode as NameInputMode)
          : 'optional',
        namePromptText: item.namePromptText?.slice(0, 120) || undefined,
        defaultTargetName: item.defaultTargetName?.slice(0, 60) || undefined,
        channelPrivate: Boolean(item.channelPrivate),
        channelReadOnly: Boolean(item.channelReadOnly),
        roleColor: item.roleColor || '#7C3AED',
        assignCreatedRole: item.assignCreatedRole !== false,
      });

      const createCustomCommands = Array.isArray(parsed.createCustomCommands)
        ? parsed.createCustomCommands.slice(0, 20).map((item, idx) => sanitizeNewCommand(item, idx))
        : [];

      const updateCustomCommands = Array.isArray(parsed.updateCustomCommands)
        ? parsed.updateCustomCommands
            .filter((u) => typeof u.matchName === 'string' && u.matchName.trim())
            .map((u) => {
              const patch: Partial<CustomCommand> = {};
              if (typeof u.name === 'string' && u.name.trim()) patch.name = cleanCmdName(u.name, u.matchName!);
              if (typeof u.description === 'string') patch.description = u.description.slice(0, 140);
              if (typeof u.enabled === 'boolean') patch.enabled = u.enabled;
              if (validActions.includes(u.actionType as CustomCommandActionType)) {
                patch.actionType = u.actionType as CustomCommandActionType;
              }
              if (typeof u.responseTemplate === 'string') patch.responseTemplate = u.responseTemplate.slice(0, 1500);
              if (typeof u.embedTitle === 'string') patch.embedTitle = u.embedTitle.slice(0, 100);
              if (typeof u.embedColor === 'string') patch.embedColor = u.embedColor;
              if (typeof u.targetRoleId === 'string') patch.targetRoleId = u.targetRoleId || undefined;
              if (typeof u.targetChannelId === 'string') patch.targetChannelId = u.targetChannelId || undefined;
              if (typeof u.targetCategoryId === 'string') patch.targetCategoryId = u.targetCategoryId || undefined;
              if (validPerms.includes(u.requiredPermission as CommandRequiredPermission)) {
                patch.requiredPermission = u.requiredPermission as CommandRequiredPermission;
              }
              if (typeof u.durationMinutes === 'number') patch.durationMinutes = Math.max(1, u.durationMinutes);
              if (typeof u.amount === 'number') patch.amount = Math.min(100, Math.max(1, u.amount));
              if (typeof u.deleteInvocation === 'boolean') patch.deleteInvocation = u.deleteInvocation;
              if (validNameModes.includes(u.nameInputMode as NameInputMode)) {
                patch.nameInputMode = u.nameInputMode as NameInputMode;
              }
              if (typeof u.namePromptText === 'string') patch.namePromptText = u.namePromptText.slice(0, 120);
              if (typeof u.defaultTargetName === 'string') patch.defaultTargetName = u.defaultTargetName.slice(0, 60);
              if (typeof u.channelPrivate === 'boolean') patch.channelPrivate = u.channelPrivate;
              if (typeof u.channelReadOnly === 'boolean') patch.channelReadOnly = u.channelReadOnly;
              if (typeof u.roleColor === 'string') patch.roleColor = u.roleColor;
              if (typeof u.assignCreatedRole === 'boolean') patch.assignCreatedRole = u.assignCreatedRole;
              return { matchName: u.matchName!.trim(), patch };
            })
        : [];

      const deleteCustomCommandNames = Array.isArray(parsed.deleteCustomCommandNames)
        ? parsed.deleteCustomCommandNames.map((n) => String(n).trim()).filter(Boolean)
        : [];

      const updateSystemCommands = Array.isArray(parsed.updateSystemCommands)
        ? parsed.updateSystemCommands
            .filter((s) => typeof s.sysName === 'string' && validSysNames.has(s.sysName.trim()))
            .map((s) => ({
              sysName: s.sysName!.trim(),
              enabled: typeof s.enabled === 'boolean' ? s.enabled : undefined,
              customName:
                typeof s.customName === 'string'
                  ? s.customName.trim().replace(/^[!/]+/, '').replace(/\s+/g, '_').slice(0, 32)
                  : undefined,
              customResponse: typeof s.customResponse === 'string' ? s.customResponse.slice(0, 1500) : undefined,
              deleteInvocation: typeof s.deleteInvocation === 'boolean' ? s.deleteInvocation : undefined,
            }))
        : [];

      const deleteAllCustomCommands = Boolean(parsed.deleteAllCustomCommands);
      const disableAllSystemCommands = Boolean(parsed.disableAllSystemCommands);
      const nextPrefix =
        typeof parsed.newPrefix === 'string' && parsed.newPrefix.trim()
          ? parsed.newPrefix.trim().slice(0, 5)
          : undefined;

      // Apply batch directly onto server config & persist immediately
      let nextCustom = [...customList];
      let nextEnabledSys = [...sysEnabled];
      const nextOverrides: GuildConfig['commandOverrides'] = { ...sysOverrides };

      if (deleteAllCustomCommands) {
        nextCustom = [];
      } else if (deleteCustomCommandNames.length > 0) {
        const delSet = new Set(deleteCustomCommandNames.map(normalizeCmdKey));
        nextCustom = nextCustom.filter((c) => !delSet.has(normalizeCmdKey(c.name)));
        nextEnabledSys = nextEnabledSys.filter((sysName) => {
          const ovName = nextOverrides[sysName]?.customName || '';
          return !delSet.has(normalizeCmdKey(sysName)) && !(ovName && delSet.has(normalizeCmdKey(ovName)));
        });
      }

      if (updateCustomCommands.length > 0) {
        nextCustom = nextCustom.map((cmd) => {
          const key = normalizeCmdKey(cmd.name);
          const hit = updateCustomCommands.find((u) => normalizeCmdKey(u.matchName) === key);
          return hit ? { ...cmd, ...hit.patch } : cmd;
        });
      }

      if (createCustomCommands.length > 0) {
        const existingNames = new Set(nextCustom.map((c) => normalizeCmdKey(c.name)));
        const additions = createCustomCommands.filter((c) => !existingNames.has(normalizeCmdKey(c.name)));
        nextCustom = [...additions, ...nextCustom];
      }

      if (disableAllSystemCommands) {
        nextEnabledSys = [];
      } else if (updateSystemCommands.length > 0) {
        for (const upd of updateSystemCommands) {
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

      const updatedConfig = mergeGuildConfigWithDefaults(guildId, storedCfg.name, {
        ...storedCfg,
        prefix: nextPrefix || activePrefix,
        customCommands: nextCustom,
        enabledCommands: nextEnabledSys,
        commandOverrides: nextOverrides,
        ownerUid: req.authData!.user.id || storedCfg.ownerUid || 'bot',
        updatedAt: new Date().toISOString(),
      });

      guildConfigs.set(guildId, updatedConfig);
      persistConfigs();
      await Promise.race([
        syncGuildSlashCommands(guildId).catch(() => undefined),
        new Promise<void>((r) => setTimeout(r, 3500)),
      ]);

      broadcastEvent({
        id: `evt_${Date.now()}_${Math.random()}`,
        guildId,
        eventType: 'AI_COMMANDS_UPDATED',
        actor: req.authData!.user.username,
        details: (parsed.summary || 'تحديث الأوامر بالذكاء الاصطناعي').slice(0, 180),
        severity: 'info',
        createdAt: new Date().toISOString(),
      });

      res.json({
        batch: {
          summary: parsed.summary || 'تم تنفيذ وحفظ التعديلات على الأوامر بنجاح.',
          newPrefix: nextPrefix,
          deleteAllCustomCommands,
          disableAllSystemCommands,
          deleteCustomCommandNames,
          createCustomCommands,
          updateCustomCommands,
          updateSystemCommands,
          updatedConfig,
        },
      });
    } catch (err) {
      console.error('ai-command error:', err);
      res.status(503).json({ error: formatGeminiError(err) });
    }
  });

  // --- Banner / Icon / Welcome Card Image Upload (supports PNG, JPG, WEBP, GIF up to 8MB) ---
  app.post('/api/discord/guilds/:guildId/upload-banner', requireAuth, requireGuildAdmin, (req: AuthedRequest, res: Response) => {
    const { dataUrl } = req.body as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'بيانات الصورة مفقودة.' });
      return;
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة. استخدم PNG أو JPG أو WEBP أو GIF.' });
      return;
    }
    const mimeExt = match[1].toLowerCase();
    const ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
    const cleanBase64 = match[2].replace(/\s+/g, '');
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم الصورة يتجاوز الحد الأقصى (8 ميجابايت).' });
      return;
    }
    const filename = `banner_${req.params.guildId}_${Date.now()}.${ext}`;
    const target = path.resolve(BANNERS_DIR, filename);
    if (!target.startsWith(BANNERS_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار الملف غير صالح.' });
      return;
    }
    fs.writeFileSync(target, buf);
    res.json({ url: `/uploads/banners/${filename}` });
  });

  // --- Publish Ticket Panel Directly to Discord Channel (Buttons or Select Menu Options) ---
  app.post('/api/discord/guilds/:guildId/ticket-panel/publish', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const rawCfg = req.body as Partial<GuildConfig>;
    if (!rawCfg || typeof rawCfg !== 'object' || !rawCfg.ticketPanelChannelId) {
      res.status(400).json({ error: 'اختر الروم الذي تريد إرسال بانل التذاكر إليه أولاً.' });
      return;
    }
    const existing = getOrCreateGuildConfig(guildId, rawCfg.name || 'Server');
    const cfg: GuildConfig = mergeGuildConfigWithDefaults(guildId, rawCfg.name || existing.name || 'Server', {
      ...existing,
      ...rawCfg,
      guildId,
      ownerUid: req.authData!.user.id || existing.ownerUid || 'bot',
      createdAt: existing.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    guildConfigs.set(guildId, cfg);
    persistConfigs();

    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      const channel = await guild.channels.fetch(cfg.ticketPanelChannelId);
      if (!channel || !channel.isTextBased()) {
        res.status(400).json({ error: 'الروم المحدد ليس روم كتابة صالحاً.' });
        return;
      }

      const useEmbed = cfg.ticketPanelUseEmbed !== false;
      const contentMode = cfg.ticketPanelContentMode || 'both';
      const displayMode: TicketPanelDisplayMode = cfg.ticketPanelDisplayMode === 'select_menu' ? 'select_menu' : 'buttons';
      const showText = contentMode !== 'image';
      const showImage = contentMode !== 'text';

      const files: AttachmentBuilder[] = [];
      const localBanner = showImage ? resolveLocalBannerPath(cfg.ticketPanelBannerUrl) : null;
      let bannerFilename = '';
      if (localBanner) {
        bannerFilename = path.basename(localBanner);
        files.push(new AttachmentBuilder(localBanner, { name: bannerFilename }));
      }

      if (contentMode === 'image' && files.length === 0) {
        res.status(400).json({ error: 'اخترت وضع الصورة فقط، ارفع صورة البانل أولاً.' });
        return;
      }

      const sections = (cfg.ticketSections || []).slice(0, 10);
      const sectionEmojiBySecId = new Map<string, { id: string; name: string }>();
      for (const sec of sections) {
        if (sec.iconUrl?.trim()) {
          const uploadedEmoji = await ensureTicketSectionAppEmoji(botClient, sec.iconUrl).catch(() => null);
          if (uploadedEmoji) {
            sectionEmojiBySecId.set(sec.id, uploadedEmoji);
          }
        }
      }

      const components: Array<ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>> = [];

      if (displayMode === 'select_menu' && sections.length > 0) {
        const placeholderText = (cfg.ticketSelectPlaceholder?.trim() || 'اختر القسم...').slice(0, 150);
        const menu = new StringSelectMenuBuilder()
          .setCustomId('zyro_ticket_select')
          .setPlaceholder(placeholderText);
        for (const sec of sections) {
          const opt = new StringSelectMenuOptionBuilder()
            .setLabel((sec.label || 'فتح تذكرة').slice(0, 100))
            .setValue(sec.id);
          if (sec.description?.trim()) {
            opt.setDescription(sec.description.trim().slice(0, 100));
          }
          const customSecEmoji = sectionEmojiBySecId.get(sec.id);
          if (customSecEmoji) {
            opt.setEmoji({ id: customSecEmoji.id, name: customSecEmoji.name });
          } else if (!sec.iconUrl?.trim() && sec.emoji?.trim()) {
            opt.setEmoji(sec.emoji.trim());
          }
          menu.addOptions(opt);
        }
        components.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu));
      } else {
        for (let i = 0; i < sections.length; i += 5) {
          const chunk = sections.slice(i, i + 5);
          const row = new ActionRowBuilder<ButtonBuilder>();
          for (const sec of chunk) {
            const styleMap: Record<TicketSection['buttonStyle'], ButtonStyle> = {
              primary: ButtonStyle.Primary,
              secondary: ButtonStyle.Secondary,
              success: ButtonStyle.Success,
              danger: ButtonStyle.Danger,
            };
            const btn = new ButtonBuilder()
              .setCustomId(`zyro_ticket:${sec.id}`)
              .setLabel((sec.label || 'فتح تذكرة').slice(0, 80))
              .setStyle(styleMap[sec.buttonStyle] || ButtonStyle.Primary);
            const customSecEmoji = sectionEmojiBySecId.get(sec.id);
            if (customSecEmoji) {
              btn.setEmoji({ id: customSecEmoji.id, name: customSecEmoji.name });
            } else if (!sec.iconUrl?.trim() && sec.emoji?.trim()) {
              btn.setEmoji(sec.emoji.trim());
            }
            row.addComponents(btn);
          }
          components.push(row);
        }
      }

      let sent;
      if (useEmbed) {
        const colorNum = parseInt((cfg.ticketPanelColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
        const embed = new EmbedBuilder().setColor(colorNum);
        if (showText) {
          if (cfg.ticketPanelTitle?.trim()) embed.setTitle(cfg.ticketPanelTitle.slice(0, 120));
          if (cfg.ticketPanelDescription?.trim()) embed.setDescription(cfg.ticketPanelDescription.slice(0, 1500));
          else if (!cfg.ticketPanelTitle?.trim() && !bannerFilename) embed.setDescription('اختر القسم من تحت');
        }
        if (bannerFilename) {
          embed.setImage(`attachment://${bannerFilename}`);
        }
        sent = await channel.send({
          embeds: [embed],
          components,
          files,
        });
      } else {
        const plainParts: string[] = [];
        if (showText) {
          if (cfg.ticketPanelTitle?.trim()) plainParts.push(`**${cfg.ticketPanelTitle.trim()}**`);
          if (cfg.ticketPanelDescription?.trim()) plainParts.push(cfg.ticketPanelDescription.trim());
        }
        const plainContent = plainParts.join('\n').slice(0, 2000);
        if (!plainContent && files.length === 0) {
          res.status(400).json({ error: 'أضف نصاً أو ارفع صورة قبل نشر البانل.' });
          return;
        }
        sent = await channel.send({
          content: plainContent || undefined,
          components,
          files,
        });
      }

      broadcastEvent({
        id: `evt_${Date.now()}`,
        guildId,
        eventType: 'TICKET_PANEL_PUBLISHED',
        actor: req.authData!.user.username,
        target: `#${'name' in channel ? channel.name : cfg.ticketPanelChannelId}`,
        details: 'تم إرسال بانل التذاكر إلى الديسكورد بنجاح',
        severity: 'info',
        channel: `#${'name' in channel ? channel.name : cfg.ticketPanelChannelId}`,
        createdAt: new Date().toISOString(),
      });

      res.json({ ok: true, messageId: sent.id, config: cfg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to publish panel';
      res.status(500).json({ error: msg });
    }
  });

  // --- Auto-Role: Apply Auto-Roles Retroactively to Existing Members ---
  app.post('/api/discord/guilds/:guildId/autorole/sync-existing', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }
    const cfg = getOrCreateGuildConfig(guildId);
    const bodyRoles = (req.body as { roleIds?: string[] })?.roleIds;
    const targetRoles = Array.from(
      new Set([
        ...(Array.isArray(bodyRoles) ? bodyRoles : cfg.autoRole?.humanRoleIds || []),
        ...(cfg.autoRoleId ? [cfg.autoRoleId] : []),
      ].filter((rid) => isValidSnowflake(rid)))
    );

    if (targetRoles.length === 0) {
      res.status(400).json({ error: 'اختر رتبة واحدة على الأقل لتوزيعها على الأعضاء.' });
      return;
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      const members = await guild.members.fetch();
      let updatedCount = 0;
      for (const m of members.values()) {
        if (m.user.bot) continue;
        const missing = targetRoles.filter((rid) => !m.roles.cache.has(rid) && guild.roles.cache.has(rid));
        if (missing.length === 0) continue;
        await m.roles.add(missing, 'Zyro Auto-Role Retroactive Sync').catch(() => undefined);
        updatedCount += 1;
      }
      res.json({ ok: true, updatedCount });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sync failed' });
    }
  });

  // --- Auto-Role: Publish Self-Assignable Role Panel ---
  app.post('/api/discord/guilds/:guildId/autorole/publish-panel', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const body = (req.body || {}) as { autoRole?: AutoRoleSettings };
    const cfg = getOrCreateGuildConfig(guildId);
    if (body.autoRole) {
      cfg.autoRole = { ...createDefaultAutoRoleSettings(), ...body.autoRole };
      cfg.updatedAt = new Date().toISOString();
      guildConfigs.set(guildId, cfg);
      persistConfigs();
    }

    const ar = cfg.autoRole;
    if (!ar || !ar.selfRoleChannelId || !isValidSnowflake(ar.selfRoleChannelId)) {
      res.status(400).json({ error: 'اختر روم نشر بانل الرتب الذاتي أولاً.' });
      return;
    }
    const items = (ar.selfRoleItems || []).filter((i) => isValidSnowflake(i.roleId));
    if (items.length === 0) {
      res.status(400).json({ error: 'أضف رتبة واحدة على الأقل في البانل قبل الإرسال.' });
      return;
    }
    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      const ch = await guild.channels.fetch(ar.selfRoleChannelId);
      if (!ch || !ch.isTextBased()) {
        res.status(400).json({ error: 'الروم المحدد ليس روم كتابة صالحاً.' });
        return;
      }

      const components: Array<ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>> = [];
      if (ar.selfRoleDisplayMode === 'select_menu') {
        const menu = new StringSelectMenuBuilder()
          .setCustomId('zyro_selfrole_select')
          .setPlaceholder('اختر الرتب المناسبة لك...')
          .setMinValues(0)
          .setMaxValues(ar.selfRoleMultiSelect === false ? 1 : Math.min(25, items.length));
        for (const item of items.slice(0, 25)) {
          const opt = new StringSelectMenuOptionBuilder()
            .setLabel((item.label || 'رتبة').slice(0, 100))
            .setValue(item.roleId);
          if (item.description?.trim()) opt.setDescription(item.description.trim().slice(0, 100));
          if (item.emoji?.trim()) opt.setEmoji(item.emoji.trim());
          menu.addOptions(opt);
        }
        components.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu));
      } else {
        const styleMap = {
          primary: ButtonStyle.Primary,
          secondary: ButtonStyle.Secondary,
          success: ButtonStyle.Success,
          danger: ButtonStyle.Danger,
        };
        for (let i = 0; i < Math.min(25, items.length); i += 5) {
          const row = new ActionRowBuilder<ButtonBuilder>();
          for (const item of items.slice(i, i + 5)) {
            const btn = new ButtonBuilder()
              .setCustomId(`zyro_selfrole:${item.roleId}`)
              .setLabel((item.label || 'رتبة').slice(0, 80))
              .setStyle(styleMap[item.buttonStyle || 'primary'] || ButtonStyle.Primary);
            if (item.emoji?.trim()) btn.setEmoji(item.emoji.trim());
            row.addComponents(btn);
          }
          components.push(row);
        }
      }

      let sent;
      if (ar.selfRoleUseEmbed !== false) {
        const colorNum = parseInt((ar.selfRoleColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
        const embed = new EmbedBuilder()
          .setColor(colorNum)
          .setTitle((ar.selfRoleTitle || 'اختر رتبك').slice(0, 120))
          .setDescription((ar.selfRoleDescription || 'اضغط لاختيار الرتبة').slice(0, 1500));
        sent = await ch.send({ embeds: [embed], components });
      } else {
        const text = [ar.selfRoleTitle ? `**${ar.selfRoleTitle}**` : '', ar.selfRoleDescription || '']
          .filter(Boolean)
          .join('\n')
          .slice(0, 2000);
        sent = await ch.send({ content: text || 'اختر رتبك من تحت:', components });
      }

      res.json({ ok: true, messageId: sent.id, config: cfg });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to publish self-role panel' });
    }
  });

  // --- Temp Voice: Auto-Create Category & Creator Voice Channel ("create voice" or custom) ---
  app.post('/api/discord/guilds/:guildId/temp-voice/setup', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }

    const cfg = getOrCreateGuildConfig(guildId);
    const bodyTv = (req.body as { tempVoice?: Partial<TempVoiceSettings> })?.tempVoice;
    const tv: TempVoiceSettings = {
      ...createDefaultTempVoiceSettings(),
      ...(cfg.tempVoice || {}),
      ...(bodyTv || {}),
      enabled: true,
    };

    try {
      const guild = await botClient.guilds.fetch(guildId);
      await guild.channels.fetch().catch(() => undefined);

      let catId = tv.categoryId && isValidSnowflake(tv.categoryId) ? tv.categoryId : '';
      if (!catId || !guild.channels.cache.has(catId)) {
        const existingCat = guild.channels.cache.find(
          (c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase().includes('voice')
        );
        if (existingCat) {
          catId = existingCat.id;
        } else {
          const newCat = await guild.channels.create({
            name: 'الرومات الصوتية المؤقتة',
            type: ChannelType.GuildCategory,
            reason: 'Zyro Temp Voice Setup',
          });
          catId = newCat.id;
        }
      }

      const desiredName = (tv.creatorChannelName || 'create voice').trim().slice(0, 90) || 'create voice';
      let creatorCh = tv.creatorChannelId && isValidSnowflake(tv.creatorChannelId)
        ? guild.channels.cache.get(tv.creatorChannelId)
        : undefined;

      if (!creatorCh) {
        creatorCh = guild.channels.cache.find(
          (c) => c.type === ChannelType.GuildVoice && c.name.trim().toLowerCase() === desiredName.toLowerCase()
        );
      }

      if (creatorCh) {
        if (creatorCh.name !== desiredName && 'setName' in creatorCh) {
          await creatorCh.setName(desiredName).catch(() => undefined);
        }
      } else {
        creatorCh = await guild.channels.create({
          name: desiredName,
          type: ChannelType.GuildVoice,
          parent: catId,
          reason: 'Zyro Temp Voice Creator Channel',
        });
      }

      cfg.tempVoice = {
        ...tv,
        enabled: true,
        categoryId: catId,
        creatorChannelId: creatorCh.id,
        creatorChannelName: desiredName,
      };
      cfg.updatedAt = new Date().toISOString();
      guildConfigs.set(guildId, cfg);
      persistConfigs();

      res.json({ ok: true, config: cfg, channelId: creatorCh.id, categoryId: catId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Temp voice setup failed' });
    }
  });

  // --- Colors: Generate Numbered Palette Image via @napi-rs/canvas ---
  app.post('/api/discord/guilds/:guildId/colors/generate-image', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const body = (req.body || {}) as { items?: ColorRoleOption[]; title?: string };
    const cfg = getOrCreateGuildConfig(guildId);
    const items = Array.isArray(body.items) && body.items.length > 0 ? body.items : cfg.colors?.items || [];
    if (items.length === 0) {
      res.status(400).json({ error: 'أضف لوناً واحداً على الأقل لتوليد الصورة.' });
      return;
    }
    try {
      const buf = await generateColorPaletteImageBuffer(items, body.title ?? cfg.colors?.title);
      const filename = `colors_${guildId}_${Date.now()}.png`;
      const target = path.resolve(BANNERS_DIR, filename);
      if (!target.startsWith(BANNERS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid path' });
        return;
      }
      fs.writeFileSync(target, buf);
      res.json({ ok: true, url: `/uploads/banners/${filename}` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Palette image generation failed' });
    }
  });

  // --- Colors: Auto-Create / Sync Colored Discord Roles ---
  app.post('/api/discord/guilds/:guildId/colors/sync-roles', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }
    const cfg = getOrCreateGuildConfig(guildId);
    const bodyColors = (req.body as { colors?: ColorsSettings })?.colors;
    if (bodyColors) {
      cfg.colors = { ...createDefaultColorsSettings(), ...bodyColors };
      cfg.updatedAt = new Date().toISOString();
      guildConfigs.set(guildId, cfg);
      persistConfigs();
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      const result = await syncColorRolesForGuild(guild, cfg);
      const updatedCfg = getOrCreateGuildConfig(guildId, guild.name);
      res.json({ ok: true, ...result, config: updatedCfg });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Color role sync failed' });
    }
  });

  // --- Colors: Publish Colors Image + Numbered Dropdown Options to Discord ---
  app.post('/api/discord/guilds/:guildId/colors/publish', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }
    const cfg = getOrCreateGuildConfig(guildId);
    const bodyColors = (req.body as { colors?: ColorsSettings })?.colors;
    if (bodyColors) {
      cfg.colors = { ...createDefaultColorsSettings(), ...bodyColors, enabled: true };
      cfg.updatedAt = new Date().toISOString();
      guildConfigs.set(guildId, cfg);
      persistConfigs();
    }

    const colorsCfg = cfg.colors;
    if (!colorsCfg || !colorsCfg.channelId || !isValidSnowflake(colorsCfg.channelId)) {
      res.status(400).json({ error: 'اختر روم الألوان في السيرفر أولاً.' });
      return;
    }
    if (!colorsCfg.items || colorsCfg.items.length === 0) {
      res.status(400).json({ error: 'أضف لوناً واحداً على الأقل قبل النشر.' });
      return;
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      await syncColorRolesForGuild(guild, cfg);
      const syncedCfg = getOrCreateGuildConfig(guildId, guild.name);
      const syncedColors = syncedCfg.colors!;

      const ch = await guild.channels.fetch(syncedColors.channelId);
      if (!ch || !ch.isTextBased()) {
        res.status(400).json({ error: 'الروم المحدد للألوان غير صالح.' });
        return;
      }

      const files: AttachmentBuilder[] = [];
      let chartFilename = '';
      const localImg = resolveLocalBannerPath(syncedColors.imageUrl);
      if (localImg) {
        chartFilename = path.basename(localImg);
        files.push(new AttachmentBuilder(localImg, { name: chartFilename }));
      } else {
        const autoBuf = await generateColorPaletteImageBuffer(syncedColors.items, syncedColors.title);
        chartFilename = 'colors_palette.png';
        files.push(new AttachmentBuilder(autoBuf, { name: chartFilename }));
      }

      const menu = new StringSelectMenuBuilder()
        .setCustomId('zyro_color_select')
        .setPlaceholder((syncedColors.placeholder || 'اختر رقم اللون...').slice(0, 150))
        .setMinValues(1)
        .setMaxValues(1);

      for (const item of syncedColors.items.slice(0, 24)) {
        const num = (item.number || '').trim() || '1';
        menu.addOptions(
          new StringSelectMenuOptionBuilder()
            .setLabel(`${num} — ${item.label || 'لون'}`.slice(0, 100))
            .setDescription(`رقم ${num} (${item.hex})`.slice(0, 100))
            .setValue(item.id)
        );
      }
      menu.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel('إزالة اللون الحالي')
          .setDescription('حذف رتبة اللون من حسابك')
          .setValue('remove_color')
      );

      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);

      let sent;
      if (syncedColors.useEmbed) {
        const colorNum = parseInt((syncedColors.embedColor || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
        const embed = new EmbedBuilder().setColor(colorNum);
        if (syncedColors.title?.trim()) embed.setTitle(syncedColors.title.trim().slice(0, 120));
        if (syncedColors.description?.trim()) embed.setDescription(syncedColors.description.trim().slice(0, 1500));
        embed.setImage(`attachment://${chartFilename}`);
        sent = await ch.send({ embeds: [embed], files, components: [row] });
      } else {
        const caption = [
          syncedColors.title?.trim() ? `**${syncedColors.title.trim()}**` : '',
          syncedColors.description?.trim() || '',
        ]
          .filter(Boolean)
          .join('\n')
          .slice(0, 2000);
        sent = await ch.send({
          content: caption || undefined,
          files,
          components: [row],
        });
      }

      broadcastEvent({
        id: `evt_${Date.now()}`,
        guildId,
        eventType: 'COLORS_PANEL_PUBLISHED',
        actor: req.authData!.user.username,
        target: `#${'name' in ch ? ch.name : syncedColors.channelId}`,
        details: `تم نشر لوحة الألوان (${syncedColors.items.length} ألوان)`,
        severity: 'info',
        channel: `#${'name' in ch ? ch.name : syncedColors.channelId}`,
        createdAt: new Date().toISOString(),
      });

      res.json({ ok: true, messageId: sent.id, config: syncedCfg });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to publish color panel' });
    }
  });

  // --- Direct Broadcast Dispatch (optional web trigger) ---
  app.post('/api/discord/guilds/:guildId/broadcast', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const guildId = req.params.guildId;
    const { title, message, targetType, targetId, targetLabel } = req.body as {
      title?: string;
      message?: string;
      targetType?: 'all' | 'role' | 'channel';
      targetId?: string;
      targetLabel?: string;
    };
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }

    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد.' });
      return;
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      let sentCount = 0;

      if (targetType === 'channel' && targetId) {
        const ch = await guild.channels.fetch(targetId);
        if (ch && ch.isTextBased()) {
          const embed = new EmbedBuilder().setTitle(title).setDescription(message).setColor(0x7c3aed);
          await ch.send({ embeds: [embed] });
          sentCount = guild.memberCount;
        }
      } else {
        const members = await guild.members.fetch();
        for (const member of members.values()) {
          if (member.user.bot) continue;
          if (targetType === 'role' && targetId && !member.roles.cache.has(targetId)) continue;
          await member.send(`**${title}**\n${message}`).catch(() => undefined);
          sentCount += 1;
          await new Promise((r) => setTimeout(r, 150));
        }
      }

      broadcastEvent({
        id: `evt_${Date.now()}`,
        guildId,
        eventType: 'BROADCAST_SENT',
        actor: req.authData!.user.username,
        target: targetLabel || targetType,
        details: `تم إرسال "${title}" إلى ${sentCount} مستلم`,
        severity: 'info',
        createdAt: new Date().toISOString(),
      });

      res.json({ ok: true, sentCount });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Broadcast failed' });
    }
  });

  // --- Levels, XP & Credits Economy ---
  app.get('/api/discord/guilds/:guildId/economy/overview', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const { guildId } = req.params;
    const cfg = getOrCreateGuildConfig(guildId);
    const botClient = resolveGuildBotClient(guildId);
    const guildMembersOptions: OwnerGuildMemberOption[] = [];

    if (botClient?.isReady()) {
      const guild =
        botClient.guilds.cache.get(guildId) ||
        (await Promise.race([
          botClient.guilds.fetch(guildId).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
        ]));
      if (guild) {
        if (guild.members.cache.size < 20) {
          await Promise.race([
            guild.members.fetch({ limit: 100 }).catch(() => null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
          ]);
        }
        for (const m of guild.members.cache.values()) {
          if (m.user.bot) continue;
          guildMembersOptions.push({
            id: m.id,
            username: m.user.username,
            globalName: m.displayName || m.user.globalName || m.user.username,
            avatarUrl: m.user.displayAvatarURL({ extension: 'png', size: 64 }),
          });
        }
        guildMembersOptions.sort((a, b) => a.globalName.localeCompare(b.globalName));
      }
    }

    const members = getGuildEconomyList(guildId).sort((a, b) => b.xp - a.xp || b.credits - a.credits);
    const transactions = creditTransactions.filter((t) => t.guildId === guildId).slice(0, 120);

    res.json({
      members,
      transactions,
      guildMembers: guildMembersOptions.slice(0, 150),
      levels: cfg.levels,
      credits: cfg.credits,
    });
  });

  app.get('/api/discord/guilds/:guildId/economy/preview-card', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const { guildId } = req.params;
    const cfg = getOrCreateGuildConfig(guildId);
    const botClient = resolveGuildBotClient(guildId);
    const guild = botClient?.isReady() ? botClient.guilds.cache.get(guildId) || null : null;
    const user = req.authData!.user;
    const existing = memberEconomy.get(economyKey(guildId, user.id));
    const sampleRec: MemberEconomyRecord = existing || {
      guildId,
      userId: user.id,
      username: user.username,
      globalName: user.globalName || user.username,
      avatarUrl: user.avatarUrl,
      xp: 485,
      level: 3,
      totalMessages: 42,
      voiceMinutes: 75,
      credits: 1250,
      updatedAt: new Date().toISOString(),
    };

    const overrideAccent = typeof req.query.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.query.color) ? req.query.color : undefined;
    const overrideCurrency = typeof req.query.currency === 'string' && req.query.currency.trim() ? req.query.currency.trim().slice(0, 24) : undefined;
    const effectiveCfg: GuildConfig = {
      ...cfg,
      credits: {
        ...createDefaultCreditsSettings(),
        ...(cfg.credits || {}),
        ...(overrideAccent ? { cardThemeColor: overrideAccent } : {}),
        ...(overrideCurrency ? { currencyName: overrideCurrency } : {}),
      },
    };

    const png = await renderMemberStatsCard({
      guild,
      cfg: effectiveCfg,
      rec: sampleRec,
      avatarUrl: user.avatarUrl,
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(png);
  });

  // Credits adjustments & resets are strictly Discord-only via slash/text commands
  app.post('/api/discord/guilds/:guildId/economy/credits/adjust', requireAuth, requireGuildAdmin, (_req: AuthedRequest, res: Response) => {
    res.status(403).json({
      error: 'إضافة وتعديل وتصفير الأرصدة متاح فقط من داخل سيرفر ديسكورد عبر أوامر الإدارة المخصصة.',
    });
  });

  app.post('/api/discord/guilds/:guildId/economy/credits/reset-all', requireAuth, requireGuildAdmin, (_req: AuthedRequest, res: Response) => {
    res.status(403).json({
      error: 'تصفير الأرصدة متاح فقط من داخل سيرفر ديسكورد عبر أوامر الإدارة المخصصة.',
    });
  });

  // --- Rules Builder: Publish Embed with Banner, Thumbnail & Custom Server Emojis ---
  app.post('/api/discord/guilds/:guildId/rules/publish', requireAuth, requireGuildAdmin, async (req: AuthedRequest, res: Response) => {
    const { guildId } = req.params;
    const body = (req.body || {}) as { rulesPanel?: Partial<RulesPanelSettings> };
    const existing = getOrCreateGuildConfig(guildId);
    const mergedRules: RulesPanelSettings = {
      ...createDefaultRulesPanelSettings(),
      ...(existing.rulesPanel || {}),
      ...(body.rulesPanel || {}),
      items: Array.isArray(body.rulesPanel?.items)
        ? body.rulesPanel!.items
        : existing.rulesPanel?.items || createDefaultRulesPanelSettings().items,
    };

    const updatedCfg = mergeGuildConfigWithDefaults(guildId, existing.name, {
      ...existing,
      rulesPanel: mergedRules,
      updatedAt: new Date().toISOString(),
    });
    guildConfigs.set(guildId, updatedCfg);
    persistConfigs();

    if (!mergedRules.channelId || !isValidSnowflake(mergedRules.channelId)) {
      res.status(400).json({ error: 'اختر الروم الذي تريد إرسال القوانين إليه أولاً.' });
      return;
    }

    const botClient = resolveGuildBotClient(guildId);
    if (!botClient || !botClient.isReady()) {
      res.status(503).json({ error: 'البوت غير متصل بالديسكورد حالياً.' });
      return;
    }

    try {
      const guild = await botClient.guilds.fetch(guildId);
      const ch = await guild.channels.fetch(mergedRules.channelId);
      if (!ch || !ch.isTextBased()) {
        res.status(400).json({ error: 'الروم المحدد ليس روم كتابة صالحاً.' });
        return;
      }

      const colorNum =
        parseInt((mergedRules.embedColor || mergedRules.color || '#7C3AED').replace('#', ''), 16) || 0x7c3aed;
      const embed = new EmbedBuilder().setColor(colorNum);

      if (mergedRules.title?.trim()) embed.setTitle(mergedRules.title.trim().slice(0, 240));
      if (mergedRules.description?.trim()) embed.setDescription(mergedRules.description.trim().slice(0, 4000));
      if (mergedRules.showServerIcon !== false && guild.iconURL()) {
        embed.setAuthor({ name: guild.name, iconURL: guild.iconURL() || undefined });
      }
      if (mergedRules.footerText?.trim()) {
        embed.setFooter({ text: mergedRules.footerText.trim().slice(0, 200) });
      }

      const validItems = (mergedRules.items || [])
        .filter((it) => it && (it.title?.trim() || it.description?.trim()))
        .slice(0, 25);
      for (const it of validItems) {
        const prefix = it.emoji?.trim() ? `${it.emoji.trim()} ` : '';
        const fieldName = `${prefix}${it.title?.trim() || 'قانون'}`.slice(0, 250);
        const fieldValue = (it.description?.trim() || '—').slice(0, 1020);
        embed.addFields({ name: fieldName, value: fieldValue, inline: false });
      }

      const files: AttachmentBuilder[] = [];
      const attachImageUrl = (rawUrl: string | undefined, target: 'image' | 'thumbnail') => {
        const clean = (rawUrl || '').trim();
        if (!clean) return;
        const localPath = resolveLocalBannerPath(clean);
        if (localPath) {
          const fname = `${target}_${path.basename(localPath)}`;
          files.push(new AttachmentBuilder(localPath, { name: fname }));
          if (target === 'image') embed.setImage(`attachment://${fname}`);
          else embed.setThumbnail(`attachment://${fname}`);
        } else if (isSafeHttpUrl(clean)) {
          if (target === 'image') embed.setImage(clean);
          else embed.setThumbnail(clean);
        }
      };

      attachImageUrl(mergedRules.bannerUrl || mergedRules.imageUrl, 'image');
      attachImageUrl(mergedRules.thumbnailUrl, 'thumbnail');

      let mentionContent: string | undefined;
      if (mergedRules.mentionRoleId === 'everyone' || mergedRules.mentionRoleId === guild.id) {
        mentionContent = '@everyone';
      } else if (mergedRules.mentionRoleId === 'here') {
        mentionContent = '@here';
      } else if (mergedRules.mentionRoleId && isValidSnowflake(mergedRules.mentionRoleId)) {
        mentionContent = `<@&${mergedRules.mentionRoleId}>`;
      }

      const sent = await ch.send({
        ...(mentionContent ? { content: mentionContent } : {}),
        embeds: [embed],
        files,
      });

      broadcastEvent({
        id: `evt_${Date.now()}`,
        guildId,
        eventType: 'RULES_PANEL_PUBLISHED',
        actor: req.authData!.user.username,
        target: `#${'name' in ch ? ch.name : mergedRules.channelId}`,
        details: `تم نشر قوانين السيرفر (${validItems.length} بنود)`,
        severity: 'info',
        channel: `#${'name' in ch ? ch.name : mergedRules.channelId}`,
        createdAt: new Date().toISOString(),
      });

      res.json({ ok: true, messageId: sent.id, config: updatedCfg });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to publish rules panel' });
    }
  });

  app.post('/api/discord/guilds/:guildId/economy/levels/reset', requireAuth, requireGuildAdmin, (req: AuthedRequest, res: Response) => {
    const { guildId } = req.params;
    const { targetUserId } = req.body as { targetUserId?: string };
    const nowIso = new Date().toISOString();
    let affected = 0;

    if (targetUserId && isValidSnowflake(targetUserId)) {
      const key = economyKey(guildId, targetUserId.trim());
      const rec = memberEconomy.get(key);
      if (rec) {
        rec.xp = 0;
        rec.level = 0;
        rec.totalMessages = 0;
        rec.voiceMinutes = 0;
        rec.updatedAt = nowIso;
        memberEconomy.set(key, rec);
        affected = 1;
      }
    } else {
      for (const [k, rec] of memberEconomy.entries()) {
        if (rec.guildId === guildId) {
          rec.xp = 0;
          rec.level = 0;
          rec.totalMessages = 0;
          rec.voiceMinutes = 0;
          rec.updatedAt = nowIso;
          memberEconomy.set(k, rec);
          affected += 1;
        }
      }
    }
    persistMemberEconomy();

    broadcastEvent({
      id: `evt_${Date.now()}`,
      guildId,
      eventType: 'LEVELS_RESET',
      actor: req.authData!.user.username,
      details: targetUserId ? `تم تصفير مستوى العضو ${targetUserId}` : `تم تصفير جميع مستويات السيرفر (${affected} عضو)`,
      severity: 'warning',
      createdAt: nowIso,
    });

    res.json({ ok: true, affected });
  });

  // --- Custom Bot Hosting (Token hosting, Live Presence, Story Text, Identity) ---
  app.get('/api/custom-bots', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authData!.user;
    const isOwner = isSiteOwnerUser(user);
    const canCreateBot = userCanHostCustomBot(user.id, user.username);
    const list = Array.from(customBotRecords.values())
      .filter((rec) => isOwner || rec.ownerDiscordId === user.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map(toHostedBotSummary);

    res.json({
      bots: list,
      canCreateBot,
      customBotAccess: platformSettings.customBotAccess,
      isSiteOwner: isOwner,
    });
  });

  app.post('/api/custom-bots', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authData!.user;
    const isOwner = isSiteOwnerUser(user);
    if (!userCanHostCustomBot(user.id, user.username)) {
      res.status(403).json({
        error: 'استضافة البوت الخاص متاحة فقط للسيرفرات التي تملك عضوية Zyro Pro الممنوحة من مالك الموقع.',
      });
      return;
    }

    const userBotsCount = Array.from(customBotRecords.values()).filter((b) => b.ownerDiscordId === user.id).length;
    if (!isOwner && userBotsCount >= 3) {
      res.status(400).json({ error: 'الحد الأقصى للبوات المستضافة لكل حساب هو 3 بوتات.' });
      return;
    }

    const { token, name, presence, avatarUrl } = req.body as {
      token?: string;
      name?: string;
      presence?: Partial<BotPresenceConfig>;
      avatarUrl?: string;
    };

    const cleanToken = typeof token === 'string' ? token.trim() : '';
    if (!cleanToken || cleanToken.length < 30 || cleanToken.includes(' ')) {
      res.status(400).json({ error: 'توكن البوت غير صالح، تأكد من نسخه بشكل صحيح من Discord Developer Portal.' });
      return;
    }

    // Validate token with Discord API before saving
    let botMeta: { id?: string; username?: string; discriminator?: string; avatar?: string } = {};
    try {
      const checkRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bot ${cleanToken}` },
      });
      if (!checkRes.ok) {
        res.status(400).json({ error: 'توكن البوت مرفوض من ديسكورد. تأكد من صحة التوكن.' });
        return;
      }
      botMeta = (await checkRes.json()) as { id?: string; username?: string; discriminator?: string; avatar?: string };
    } catch {
      res.status(502).json({ error: 'تعذر التحقق من التوكن عبر خوادم ديسكورد.' });
      return;
    }

    const id = `cbot_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const record: HostedBotRecord = {
      id,
      ownerDiscordId: user.id,
      ownerUsername: user.username,
      name: (name || botMeta.username || 'Zyro Custom Bot').trim().slice(0, 32),
      encryptedToken: encryptSecret(cleanToken),
      tokenLast4: cleanToken.slice(-6),
      enabled: true,
      presence: normalizeBotPresence(presence),
      botId: botMeta.id,
      botTag: botMeta.username
        ? botMeta.discriminator && botMeta.discriminator !== '0'
          ? `${botMeta.username}#${botMeta.discriminator}`
          : botMeta.username
        : undefined,
      avatarUrl:
        avatarUrl?.trim() ||
        (botMeta.id && botMeta.avatar
          ? `https://cdn.discordapp.com/avatars/${botMeta.id}/${botMeta.avatar}.png`
          : undefined),
      guildIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    customBotRecords.set(id, record);
    persistCustomBots();

    const startRes = await startCustomBotClient(record);
    const client = customBotClients.get(id);
    if (startRes.ok && client?.isReady()) {
      await updateBotIdentity(client, {
        username: name?.trim() && name.trim() !== botMeta.username ? name.trim() : undefined,
        avatarUrl: avatarUrl?.trim() || undefined,
      }).catch(() => undefined);
    }

    const finalRecord = customBotRecords.get(id) || record;
    res.json({
      ok: true,
      bot: toHostedBotSummary(finalRecord),
      warning: startRes.ok ? undefined : startRes.error,
    });
  });

  app.patch('/api/custom-bots/:botId', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { botId } = req.params;
    const record = customBotRecords.get(botId);
    if (!record) {
      res.status(404).json({ error: 'البوت غير موجود.' });
      return;
    }
    const isOwner = isSiteOwnerUser(req.authData!.user);
    if (!isOwner && record.ownerDiscordId !== req.authData!.user.id) {
      res.status(403).json({ error: 'ليس لديك صلاحية لتعديل هذا البوت.' });
      return;
    }

    const { token, name, username, avatarUrl, presence, enabled } = req.body as {
      token?: string;
      name?: string;
      username?: string;
      avatarUrl?: string;
      presence?: Partial<BotPresenceConfig>;
      enabled?: boolean;
    };

    let tokenChanged = false;
    if (typeof token === 'string' && token.trim() && !token.trim().startsWith('••••')) {
      const cleanToken = token.trim();
      const checkRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bot ${cleanToken}` },
      }).catch(() => null);
      if (!checkRes || !checkRes.ok) {
        res.status(400).json({ error: 'التوكن الجديد غير صالح.' });
        return;
      }
      record.encryptedToken = encryptSecret(cleanToken);
      record.tokenLast4 = cleanToken.slice(-6);
      tokenChanged = true;
    }

    if (presence) {
      record.presence = normalizeBotPresence({ ...record.presence, ...presence });
    }
    const nextBotUsername = (username ?? name)?.trim();
    if (nextBotUsername) {
      record.name = nextBotUsername.slice(0, 32);
    }
    if (typeof enabled === 'boolean') {
      record.enabled = enabled;
    }
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      record.avatarUrl = avatarUrl.trim();
    }
    record.updatedAt = new Date().toISOString();
    customBotRecords.set(botId, record);
    persistCustomBots();

    let identityWarning: string | undefined;
    if (!record.enabled) {
      await stopCustomBotClient(botId);
    } else if (tokenChanged || !customBotClients.get(botId)?.isReady()) {
      const startRes = await startCustomBotClient(record);
      if (!startRes.ok) identityWarning = startRes.error;
    } else {
      const client = customBotClients.get(botId) || null;
      applyBotPresence(client, record.presence);
      if (nextBotUsername || (typeof avatarUrl === 'string' && avatarUrl.trim())) {
        const idRes = await updateBotIdentity(client, {
          username: nextBotUsername,
          avatarUrl: typeof avatarUrl === 'string' ? avatarUrl.trim() : undefined,
        });
        if (!idRes.ok) identityWarning = idRes.error;
        if (client?.user) {
          record.botTag = client.user.tag;
          record.name = client.user.username;
          record.avatarUrl = client.user.displayAvatarURL({ extension: 'png', size: 256 });
          customBotRecords.set(botId, record);
          persistCustomBots();
        }
      }
    }

    res.json({
      ok: true,
      bot: toHostedBotSummary(customBotRecords.get(botId) || record),
      warning: identityWarning,
    });
  });

  app.post('/api/custom-bots/:botId/action', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { botId } = req.params;
    const { action } = req.body as { action?: 'start' | 'stop' | 'restart' };
    const record = customBotRecords.get(botId);
    if (!record) {
      res.status(404).json({ error: 'البوت غير موجود.' });
      return;
    }
    const isOwner = isSiteOwnerUser(req.authData!.user);
    if (!isOwner && record.ownerDiscordId !== req.authData!.user.id) {
      res.status(403).json({ error: 'ليس لديك صلاحية للتحكم بهذا البوت.' });
      return;
    }

    if (action === 'stop') {
      record.enabled = false;
      record.updatedAt = new Date().toISOString();
      customBotRecords.set(botId, record);
      persistCustomBots();
      await stopCustomBotClient(botId);
    } else {
      record.enabled = true;
      record.updatedAt = new Date().toISOString();
      customBotRecords.set(botId, record);
      persistCustomBots();
      const startRes = await startCustomBotClient(record);
      if (!startRes.ok) {
        res.status(400).json({
          error: startRes.error || 'تعذر تشغيل البوت',
          bot: toHostedBotSummary(customBotRecords.get(botId) || record),
        });
        return;
      }
    }

    res.json({ ok: true, bot: toHostedBotSummary(customBotRecords.get(botId) || record) });
  });

  app.delete('/api/custom-bots/:botId', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { botId } = req.params;
    const record = customBotRecords.get(botId);
    if (!record) {
      res.status(404).json({ error: 'البوت غير موجود.' });
      return;
    }
    const isOwner = isSiteOwnerUser(req.authData!.user);
    if (!isOwner && record.ownerDiscordId !== req.authData!.user.id) {
      res.status(403).json({ error: 'ليس لديك صلاحية لحذف هذا البوت.' });
      return;
    }
    await stopCustomBotClient(botId);
    customBotRecords.delete(botId);
    persistCustomBots();
    res.json({ ok: true });
  });

  // --- Site Owner (00.c0) Exclusive Control Center Routes ---
  app.get('/api/owner/overview', requireAuth, requireSiteOwner, async (_req: AuthedRequest, res: Response) => {
    const botGuilds = await fetchBotGuildIds();
    const serverIds = new Set<string>([...botGuilds.keys(), ...guildConfigs.keys()]);
    const servers: OwnerServerEntry[] = [];

    for (const gid of serverIds) {
      const botMeta = botGuilds.get(gid);
      if (!botMeta) continue;
      const cfg = guildConfigs.get(gid);
      servers.push({
        id: gid,
        name: botMeta.name || cfg?.name || `Server ${gid}`,
        iconUrl: botMeta.iconUrl || null,
        memberCount: botMeta.memberCount || 0,
        handledBy: botMeta.handledBy,
        botTag: botMeta.botTag,
        proLicense: getGuildProLicense(gid),
      });
    }
    servers.sort((a, b) => b.memberCount - a.memberCount);

    const customBots = Array.from(customBotRecords.values())
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map(toHostedBotSummary);

    const orders = Array.from(membershipOrders.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
    const activeMemberGrants = orders.filter((o) => o.kind === 'server_vip' && o.status === 'paid').length;

    const payload: OwnerOverviewResponse = {
      mainBot: buildMainBotAdminView(),
      platformSettings,
      servers,
      customBots,
      orders,
      stats: {
        totalServers: servers.length,
        proServers: servers.filter((s) => s.proLicense.active).length,
        grantedMemberships: orders.length,
        activeMemberGrants,
        activeCustomBots: customBots.filter((b) => b.connected).length,
      },
    };
    res.json(payload);
  });

  app.post('/api/owner/main-bot', requireAuth, requireSiteOwner, async (req: AuthedRequest, res: Response) => {
    const { token, clearCustomToken, username, avatarUrl, presence, action } = req.body as {
      token?: string;
      clearCustomToken?: boolean;
      username?: string;
      avatarUrl?: string;
      presence?: Partial<BotPresenceConfig>;
      action?: 'restart';
    };

    let needRestart = action === 'restart';
    if (clearCustomToken) {
      delete mainBotSettings.encryptedToken;
      delete mainBotSettings.tokenLast4;
      needRestart = true;
    } else if (typeof token === 'string' && token.trim() && !token.trim().startsWith('••••')) {
      const cleanToken = token.trim();
      const checkRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bot ${cleanToken}` },
      }).catch(() => null);
      if (!checkRes || !checkRes.ok) {
        res.status(400).json({ error: 'توكن البوت الأساسي الجديد مرفوض من ديسكورد.' });
        return;
      }
      mainBotSettings.encryptedToken = encryptSecret(cleanToken);
      mainBotSettings.tokenLast4 = cleanToken.slice(-6);
      needRestart = true;
    }

    if (presence) {
      mainBotSettings.presence = normalizeBotPresence({ ...mainBotSettings.presence, ...presence });
    }
    if (typeof username === 'string' && username.trim()) {
      mainBotSettings.username = username.trim().slice(0, 32);
    }
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      mainBotSettings.avatarUrl = avatarUrl.trim();
    }
    mainBotSettings.updatedAt = new Date().toISOString();
    persistMainBotSettings();

    let warning: string | undefined;
    if (needRestart) {
      await bootDiscordBot();
      if (mainBotLastError) warning = mainBotLastError;
    } else {
      applyBotPresence(discordClient, mainBotSettings.presence);
    }

    if (discordClient?.isReady() && (username?.trim() || avatarUrl?.trim())) {
      const idRes = await updateBotIdentity(discordClient, {
        username: username?.trim(),
        avatarUrl: avatarUrl?.trim(),
      });
      if (!idRes.ok) warning = idRes.error;
    }

    res.json({
      ok: true,
      mainBot: buildMainBotAdminView(),
      warning,
    });
  });

  app.post('/api/owner/guilds/:guildId/pro', requireAuth, requireSiteOwner, async (req: AuthedRequest, res: Response) => {
    const { guildId } = req.params;
    const { planId } = req.body as { planId?: ProPlanTierId | 'free' };
    if (!isValidSnowflake(guildId) || !planId) {
      res.status(400).json({ error: 'بيانات السيرفر أو الباقة غير صالحة.' });
      return;
    }

    if (planId === 'free') {
      const revoked: GuildProLicense = {
        guildId,
        active: false,
        planId: 'free',
        planNameAr: 'الباقة المجانية',
        planNameEn: 'Free Plan',
        activatedAt: null,
        expiresAt: null,
      };
      proLicenses.set(guildId, revoked);
      persistProLicenses();
      res.json({ ok: true, proLicense: revoked });
      return;
    }

    const plan = ZYRO_PRO_PLANS.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'الباقة غير موجودة.' });
      return;
    }

    const nowMs = Date.now();
    const paidIso = new Date(nowMs).toISOString();
    const expiresIso =
      plan.durationDays > 0 ? new Date(nowMs + plan.durationDays * 86400 * 1000).toISOString() : null;

    const granted: GuildProLicense = {
      guildId,
      active: true,
      planId: plan.id,
      planNameAr: plan.nameAr,
      planNameEn: plan.nameEn,
      activatedAt: paidIso,
      expiresAt: expiresIso,
      lastOrderId: `owner_grant_${nowMs}`,
    };
    proLicenses.set(guildId, granted);
    persistProLicenses();
    res.json({ ok: true, proLicense: granted });
  });

  app.post('/api/owner/settings', requireAuth, requireSiteOwner, (req: AuthedRequest, res: Response) => {
    const { customBotAccess } = req.body as Partial<PlatformSettings>;
    if (customBotAccess === 'pro_only' || customBotAccess === 'all') {
      platformSettings.customBotAccess = customBotAccess;
      persistPlatformSettings();
    }
    res.json({ ok: true, platformSettings });
  });

  app.get('/api/owner/guilds/:guildId/resources', requireAuth, requireSiteOwner, async (req: AuthedRequest, res: Response) => {
    const { guildId } = req.params;
    if (!isValidSnowflake(guildId)) {
      res.status(400).json({ error: 'معرف السيرفر غير صالح.' });
      return;
    }
    const client = resolveGuildBotClient(guildId);
    if (!client?.isReady()) {
      res.json({ roles: [], members: [] });
      return;
    }
    const guild: Guild | null =
      client.guilds.cache.get(guildId) ||
      (await Promise.race([
        client.guilds.fetch(guildId).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]));
    if (!guild) {
      res.json({ roles: [], members: [] });
      return;
    }

    await Promise.race([
      guild.roles.fetch().catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);
    const roles: DiscordRoleItem[] = guild.roles.cache
      .filter((r) => !r.managed && r.id !== guild.id)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({
        id: r.id,
        name: r.name,
        color: r.hexColor,
        position: r.position,
        managed: r.managed,
      }));

    if (guild.members.cache.size < 20) {
      await Promise.race([
        guild.members.fetch({ limit: 80 }).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ]);
    }
    const members: OwnerGuildMemberOption[] = guild.members.cache
      .filter((m) => !m.user.bot)
      .map((m) => ({
        id: m.id,
        username: m.user.username,
        globalName: m.displayName || m.user.globalName || m.user.username,
        avatarUrl: m.user.displayAvatarURL({ extension: 'png', size: 64 }),
      }))
      .sort((a, b) => a.globalName.localeCompare(b.globalName))
      .slice(0, 100);

    res.json({ roles, members });
  });

  app.post('/api/owner/memberships/grant', requireAuth, requireSiteOwner, async (req: AuthedRequest, res: Response) => {
    const { guildId, targetDiscordId, packageName, discordRoleId, durationDays } = req.body as {
      guildId?: string;
      targetDiscordId?: string;
      packageName?: string;
      discordRoleId?: string;
      durationDays?: number;
    };

    if (!isValidSnowflake(guildId) || !isValidSnowflake(targetDiscordId)) {
      res.status(400).json({ error: 'معرف السيرفر أو معرف العضو غير صالح.' });
      return;
    }

    const cleanGuildId = guildId.trim();
    const cleanTargetId = targetDiscordId.trim();
    const cleanTitle = (typeof packageName === 'string' && packageName.trim()) || 'عضوية VIP';
    const cleanDuration = Math.max(0, Math.floor(Number(durationDays) || 0));
    const cleanRoleId = isValidSnowflake(discordRoleId) ? discordRoleId.trim() : undefined;

    const cfg = getOrCreateGuildConfig(cleanGuildId);
    let guildName = cfg.name || 'Discord Server';
    let targetUsername = cleanTargetId;
    let targetGlobalName = cleanTargetId;
    let roleName: string | undefined;

    const client = resolveGuildBotClient(cleanGuildId);
    if (client?.isReady()) {
      const guild = client.guilds.cache.get(cleanGuildId) || (await client.guilds.fetch(cleanGuildId).catch(() => null));
      if (guild) {
        guildName = guild.name;
        const member = await guild.members.fetch(cleanTargetId).catch(() => null);
        if (member) {
          targetUsername = member.user.username;
          targetGlobalName = member.displayName || member.user.globalName || member.user.username;
        } else {
          const discordUser = await client.users.fetch(cleanTargetId).catch(() => null);
          if (discordUser) {
            targetUsername = discordUser.username;
            targetGlobalName = discordUser.globalName || discordUser.username;
          }
        }
        if (cleanRoleId) {
          const r = guild.roles.cache.get(cleanRoleId) || (await guild.roles.fetch(cleanRoleId).catch(() => null));
          if (r) roleName = `@${r.name}`;
        }
      }
    }

    const nowMs = Date.now();
    const grantedIso = new Date(nowMs).toISOString();
    const expiresIso = cleanDuration > 0 ? new Date(nowMs + cleanDuration * 86400 * 1000).toISOString() : null;

    const order: MembershipOrder = {
      id: `mem_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      kind: 'server_vip',
      guildId: cleanGuildId,
      guildName,
      packageId: `owner_vip_${nowMs}`,
      packageName: cleanTitle.slice(0, 100),
      buyerDiscordId: cleanTargetId,
      buyerUsername: targetUsername,
      buyerGlobalName: targetGlobalName,
      durationDays: cleanDuration,
      discordRoleId: cleanRoleId,
      discordRoleName: roleName,
      paymentMethodLabel: 'Owner Grant',
      status: 'paid',
      createdAt: grantedIso,
      paidAt: grantedIso,
      expiresAt: expiresIso,
    };

    let warning: string | undefined;
    if (cleanRoleId) {
      const roleRes = await assignVipRoleForOrder(order);
      order.roleAssigned = roleRes.ok;
      order.roleAssignError = roleRes.error;
      if (!roleRes.ok) {
        warning = roleRes.error || 'تم تسجيل العضوية لكن تعذر تسليم الرتبة تلقائياً.';
      }
    } else {
      order.roleAssigned = true;
    }

    membershipOrders.set(order.id, order);
    persistMembershipOrders();

    const expiryText = expiresIso ? new Date(expiresIso).toLocaleDateString('en-CA') : 'دائمة';
    await sendVipAuditDiscordLog(
      cleanGuildId,
      `👑 منح مالك الموقع عضوية **${order.packageName}** للعضو <@${cleanTargetId}> · المدة: ${expiryText}${cleanRoleId && order.roleAssigned ? ' · تم تسليم الرتبة تلقائياً' : ''}`
    );
    broadcastEvent({
      id: `evt_${Date.now()}`,
      guildId: cleanGuildId,
      eventType: 'VIP_GRANTED',
      actor: req.authData!.user.username,
      target: targetUsername,
      details: `منح مالك الموقع عضوية ${order.packageName} للعضو ${targetUsername}`,
      severity: 'info',
      createdAt: grantedIso,
    });

    res.json({ ok: true, order, warning });
  });

  app.post('/api/owner/memberships/:orderId/resync', requireAuth, requireSiteOwner, async (req: AuthedRequest, res: Response) => {
    const { orderId } = req.params;
    const order = membershipOrders.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'العضوية غير موجودة.' });
      return;
    }
    if (order.status !== 'paid' || order.kind !== 'server_vip') {
      res.status(400).json({ error: 'لا يمكن إعادة تسليم الرتبة إلا لعضويات الأعضاء النشطة.' });
      return;
    }
    const roleRes = await assignVipRoleForOrder(order);
    const updated: MembershipOrder = {
      ...order,
      roleAssigned: roleRes.ok,
      roleAssignError: roleRes.error,
    };
    membershipOrders.set(order.id, updated);
    persistMembershipOrders();
    if (!roleRes.ok) {
      res.status(400).json({ error: roleRes.error || 'تعذر تسليم الرتبة', order: updated });
      return;
    }
    res.json({ ok: true, order: updated });
  });

  app.post('/api/owner/memberships/:orderId/revoke', requireAuth, requireSiteOwner, async (req: AuthedRequest, res: Response) => {
    const { orderId } = req.params;
    const order = membershipOrders.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'العضوية غير موجودة.' });
      return;
    }
    if (order.kind === 'server_vip') {
      await removeVipRoleForOrder(order);
    } else if (order.kind === 'owner_pro') {
      proLicenses.set(order.guildId, {
        guildId: order.guildId,
        active: false,
        planId: 'free',
        planNameAr: 'الباقة المجانية',
        planNameEn: 'Free Plan',
        activatedAt: null,
        expiresAt: null,
        lastOrderId: order.id,
      });
      persistProLicenses();
    }
    const updated: MembershipOrder = {
      ...order,
      status: 'expired',
      expiresAt: new Date().toISOString(),
    };
    membershipOrders.set(order.id, updated);
    persistMembershipOrders();
    res.json({ ok: true, order: updated });
  });

  // --- Real-Time SSE Alerts Stream ---
  app.get('/api/events/stream', requireAuth, (req: AuthedRequest, res: Response) => {
    const guildId = typeof req.query.guildId === 'string' ? req.query.guildId : undefined;
    if (guildId && !userHasAdminAccessToGuild(req.authData, guildId)) {
      res.status(403).end();
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const entry = { res, guildId };
    sseClients.add(entry);
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED' })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(entry);
    });
  });

  // --- Vite / Production Static ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zyro server running on http://0.0.0.0:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  if (isIgnorableDiscordError(reason)) {
    console.warn('Ignored stale Discord interaction rejection:', (reason as Error).message);
    return;
  }
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception (kept server alive):', err);
});

createApp();
