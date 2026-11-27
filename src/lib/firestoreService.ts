import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AuditLogEntry,
  BroadcastCampaign,
  GuildConfig,
  Language,
  RolePermissionRule,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { createDefaultGuildConfig } from './defaults';

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').slice(0, max);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `id_${Date.now()}`;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

export async function ensureUserProfile(lang: Language): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: clampStr(user.displayName || user.email || 'Operator', 100),
        lang,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        lang,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadOrCreateGuildInFirestore(guildId: string, guildName: string): Promise<GuildConfig | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const safeId = sanitizeId(guildId);
  const path = `guilds/${safeId}`;
  try {
    const ref = doc(db, 'guilds', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const base = createDefaultGuildConfig(safeId, guildName, user.uid);
      const raw = data as Partial<GuildConfig>;
      return {
        ...base,
        ...raw,
        guildId: safeId,
        welcomeCard: { ...base.welcomeCard!, ...(raw.welcomeCard || {}) },
        autoRole: { ...base.autoRole!, ...(raw.autoRole || {}) },
        tempVoice: { ...base.tempVoice!, ...(raw.tempVoice || {}) },
        colors: { ...base.colors!, ...(raw.colors || {}) },
        membership: { ...base.membership!, ...(raw.membership || {}) },
        levels: { ...base.levels!, ...(raw.levels || {}) },
        credits: { ...base.credits!, ...(raw.credits || {}) },
        say: { ...base.say!, ...(raw.say || {}) },
        rulesPanel: { ...base.rulesPanel!, ...(raw.rulesPanel || {}) },
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    }
    const defaults = createDefaultGuildConfig(safeId, clampStr(guildName, 100), user.uid);
    await setDoc(ref, {
      ...defaults,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveGuildConfigToFirestore(cfg: GuildConfig): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(cfg.guildId);
  const path = `guilds/${safeId}`;
  try {
    await updateDoc(doc(db, 'guilds', safeId), {
      name: clampStr(cfg.name, 100),
      prefix: clampStr(cfg.prefix || '!', 10),
      language: cfg.language,
      welcomeEnabled: Boolean(cfg.welcomeEnabled),
      welcomeUseEmbed: Boolean(cfg.welcomeUseEmbed),
      welcomeChannelId: clampStr(cfg.welcomeChannelId, 64),
      welcomeMessage: clampStr(cfg.welcomeMessage, 1000),
      welcomeCard: cfg.welcomeCard || {},
      leaveEnabled: Boolean(cfg.leaveEnabled),
      leaveChannelId: clampStr(cfg.leaveChannelId, 64),
      leaveMessage: clampStr(cfg.leaveMessage, 1000),
      autoRoleId: clampStr(cfg.autoRoleId, 64),
      antiSpamEnabled: Boolean(cfg.antiSpamEnabled),
      antiLinksEnabled: Boolean(cfg.antiLinksEnabled),
      antiRaidEnabled: Boolean(cfg.antiRaidEnabled),
      antiBanEvasionEnabled: Boolean(cfg.antiBanEvasionEnabled),
      altAccountMinAgeDays: Math.min(365, Math.max(0, Number(cfg.altAccountMinAgeDays ?? 7) || 0)),
      banEvasionAction: cfg.banEvasionAction === 'ban' ? 'ban' : 'kick',
      antiNukeEnabled: Boolean(cfg.antiNukeEnabled),
      antiNukeThreshold: Math.min(25, Math.max(1, Number(cfg.antiNukeThreshold ?? 3) || 3)),
      antiNukeWindowSeconds: Math.min(120, Math.max(3, Number(cfg.antiNukeWindowSeconds ?? 15) || 15)),
      antiNukeWhitelistIds: (cfg.antiNukeWhitelistIds || []).slice(0, 30).map((id) => clampStr(id, 64)),
      maxMentions: Math.min(50, Math.max(1, Number(cfg.maxMentions) || 5)),
      blockedWords: (cfg.blockedWords || []).slice(0, 30).map((w) => clampStr(w, 60)),
      punishmentMode: cfg.punishmentMode,
      ticketPanelChannelId: clampStr(cfg.ticketPanelChannelId, 64),
      ticketPanelDisplayMode: cfg.ticketPanelDisplayMode || 'buttons',
      ticketSelectPlaceholder: clampStr(cfg.ticketSelectPlaceholder, 150),
      ticketPanelUseEmbed: cfg.ticketPanelUseEmbed !== false,
      ticketPanelContentMode: cfg.ticketPanelContentMode || 'both',
      ticketPanelTitle: clampStr(cfg.ticketPanelTitle, 120),
      ticketPanelDescription: clampStr(cfg.ticketPanelDescription, 1500),
      ticketPanelColor: clampStr(cfg.ticketPanelColor || '#7C3AED', 16),
      ticketPanelBannerUrl: clampStr(cfg.ticketPanelBannerUrl, 500),
      ticketInsideBannerUrl: clampStr(cfg.ticketInsideBannerUrl, 500),
      ticketWelcomeMessage: clampStr(cfg.ticketWelcomeMessage, 1500),
      ticketClaimEnabled: cfg.ticketClaimEnabled !== false,
      ticketClaimRoleIds: (cfg.ticketClaimRoleIds || []).slice(0, 30).map((id) => clampStr(id, 64)),
      ticketManageRoleIds: (cfg.ticketManageRoleIds || []).slice(0, 30).map((id) => clampStr(id, 64)),
      ticketLogChannelId: clampStr(cfg.ticketLogChannelId, 64),
      ticketSections: (cfg.ticketSections || []).slice(0, 10),
      broadcastRelayEnabled: Boolean(cfg.broadcastRelayEnabled),
      broadcastChannelId: clampStr(cfg.broadcastChannelId, 64),
      broadcastTargetRoleId: clampStr(cfg.broadcastTargetRoleId, 64),
      broadcastRelayAsEmbed: Boolean(cfg.broadcastRelayAsEmbed),
      autoLineEnabled: Boolean(cfg.autoLineEnabled),
      autoLineChannelIds: (cfg.autoLineChannelIds || []).slice(0, 30).map((id) => clampStr(id, 64)),
      autoLineImageUrl: clampStr(cfg.autoLineImageUrl, 500),
      autoLineWidth: Math.min(1600, Math.max(0, Number(cfg.autoLineWidth) || 0)),
      autoLineHeight: Math.min(1000, Math.max(0, Number(cfg.autoLineHeight) || 0)),
      autoReplies: (cfg.autoReplies || []).slice(0, 50),
      autoRole: cfg.autoRole || {},
      tempVoice: cfg.tempVoice || {},
      colors: cfg.colors || {},
      membership: cfg.membership || {},
      levels: cfg.levels || {},
      credits: cfg.credits || {},
      say: cfg.say || {},
      rulesPanel: cfg.rulesPanel || {},
      logChannelId: clampStr(cfg.logChannelId, 64),
      webhookAlertUrl: clampStr(cfg.webhookAlertUrl, 300),
      enabledCommands: (cfg.enabledCommands || []).slice(0, 30),
      commandOverrides: cfg.commandOverrides || {},
      customCommands: (cfg.customCommands || []).slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeGuildSubcollections(
  guildId: string,
  callbacks: {
    onLogs: (items: AuditLogEntry[]) => void;
    onRoles: (items: RolePermissionRule[]) => void;
    onBroadcasts: (items: BroadcastCampaign[]) => void;
  }
): Unsubscribe[] {
  const user = auth.currentUser;
  if (!user) return [];
  const safeId = sanitizeId(guildId);

  const logsPath = `guilds/${safeId}/audit_logs`;
  const unsubLogs = onSnapshot(
    query(collection(db, 'guilds', safeId, 'audit_logs'), where('ownerUid', '==', user.uid), orderBy('createdAt', 'desc')),
    (snap) => {
      callbacks.onLogs(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AuditLogEntry, 'id'>),
          createdAt: tsToIso(d.data().createdAt),
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, logsPath)
  );

  const rolesPath = `guilds/${safeId}/role_permissions`;
  const unsubRoles = onSnapshot(
    query(collection(db, 'guilds', safeId, 'role_permissions'), where('ownerUid', '==', user.uid)),
    (snap) => {
      callbacks.onRoles(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RolePermissionRule, 'id'>),
          updatedAt: tsToIso(d.data().updatedAt),
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, rolesPath)
  );

  const bcPath = `guilds/${safeId}/broadcasts`;
  const unsubBc = onSnapshot(
    query(collection(db, 'guilds', safeId, 'broadcasts'), where('ownerUid', '==', user.uid), orderBy('createdAt', 'desc')),
    (snap) => {
      callbacks.onBroadcasts(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BroadcastCampaign, 'id'>),
          createdAt: tsToIso(d.data().createdAt),
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, bcPath)
  );

  return [unsubLogs, unsubRoles, unsubBc];
}

export async function addAuditLogToFirestore(
  guildId: string,
  entry: Omit<AuditLogEntry, 'id' | 'guildId' | 'ownerUid' | 'createdAt'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeGuildId = sanitizeId(guildId);
  const logId = `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const path = `guilds/${safeGuildId}/audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'guilds', safeGuildId, 'audit_logs', logId), {
      guildId: safeGuildId,
      ownerUid: user.uid,
      eventType: clampStr(entry.eventType, 64),
      actor: clampStr(entry.actor, 80),
      target: clampStr(entry.target, 80),
      details: clampStr(entry.details, 500),
      severity: entry.severity,
      channel: clampStr(entry.channel, 64),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveRolePermissionToFirestore(
  guildId: string,
  role: Omit<RolePermissionRule, 'guildId' | 'ownerUid' | 'updatedAt'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeGuildId = sanitizeId(guildId);
  const safeRoleId = sanitizeId(role.id);
  const path = `guilds/${safeGuildId}/role_permissions/${safeRoleId}`;
  try {
    await setDoc(doc(db, 'guilds', safeGuildId, 'role_permissions', safeRoleId), {
      guildId: safeGuildId,
      ownerUid: user.uid,
      roleName: clampStr(role.roleName, 64),
      discordRoleId: clampStr(role.discordRoleId || '', 64),
      colorHex: clampStr(role.colorHex || '#5865F2', 16),
      permissions: role.permissions.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteRolePermissionFromFirestore(guildId: string, roleId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeGuildId = sanitizeId(guildId);
  const safeRoleId = sanitizeId(roleId);
  const path = `guilds/${safeGuildId}/role_permissions/${safeRoleId}`;
  try {
    await deleteDoc(doc(db, 'guilds', safeGuildId, 'role_permissions', safeRoleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addBroadcastToFirestore(
  guildId: string,
  campaign: Omit<BroadcastCampaign, 'id' | 'guildId' | 'ownerUid' | 'createdAt'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeGuildId = sanitizeId(guildId);
  const bcId = `bc_${Date.now()}`;
  const path = `guilds/${safeGuildId}/broadcasts/${bcId}`;
  try {
    await setDoc(doc(db, 'guilds', safeGuildId, 'broadcasts', bcId), {
      guildId: safeGuildId,
      ownerUid: user.uid,
      title: clampStr(campaign.title, 120),
      message: clampStr(campaign.message, 2000),
      targetType: campaign.targetType,
      targetLabel: clampStr(campaign.targetLabel, 80),
      sentCount: Math.max(0, campaign.sentCount),
      status: campaign.status,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
