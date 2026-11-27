export type Language = 'ar' | 'en';

export type PunishmentMode = 'warn' | 'mute' | 'kick' | 'ban';
export type LogSeverity = 'info' | 'warning' | 'critical';

export type PermissionKey =
  | 'overview'
  | 'tickets'
  | 'welcome'
  | 'auto_role'
  | 'temp_voice'
  | 'colors'
  | 'levels'
  | 'credits'
  | 'say'
  | 'rules'
  | 'protection'
  | 'broadcast'
  | 'auto_send'
  | 'commands'
  | 'logs'
  | 'roles'
  | 'custom_bot'
  | 'owner_panel';

export interface SelfRoleItem {
  id: string;
  roleId: string;
  label: string;
  emoji?: string;
  description?: string;
  buttonStyle?: 'primary' | 'secondary' | 'success' | 'danger';
}

export interface AutoRoleSettings {
  enabled: boolean;
  humanRoleIds: string[];
  botRoleIds: string[];
  delaySeconds: number;
  ignoreBots: boolean;
  restoreOnRejoin: boolean;
  logChannelId: string;
  selfRoleChannelId: string;
  selfRoleTitle: string;
  selfRoleDescription: string;
  selfRoleDisplayMode: 'buttons' | 'select_menu';
  selfRoleMultiSelect: boolean;
  selfRoleUseEmbed: boolean;
  selfRoleColor: string;
  selfRoleItems: SelfRoleItem[];
}

export interface TempVoiceSettings {
  enabled: boolean;
  creatorChannelId: string;
  creatorChannelName: string;
  categoryId: string;
  roomNameTemplate: string;
  defaultUserLimit: number;
  defaultBitrate: number;
  defaultPrivate: boolean;
  sendControlPanel: boolean;
  controlChannelId: string;
  deleteDelaySeconds: number;
  panelTitle: string;
  panelDescription: string;
  panelColor: string;
  staffRoleIds: string[];
}

export interface ColorRoleOption {
  id: string;
  number: string;
  label: string;
  hex: string;
  roleId?: string;
}

export interface ColorsSettings {
  enabled: boolean;
  channelId: string;
  imageUrl: string;
  title: string;
  description: string;
  useEmbed: boolean;
  embedColor: string;
  placeholder: string;
  rolePrefix: string;
  items: ColorRoleOption[];
}

export interface LevelRoleReward {
  id: string;
  level: number;
  roleId: string;
}

export interface LevelsSettings {
  enabled: boolean;
  levelUpChannelId: string;
  levelUpMessage: string;
  xpPerMessage: number;
  messageCooldownSeconds: number;
  xpPerVoiceMinute: number;
  ignoredChannelIds: string[];
  ignoredRoleIds: string[];
  rankCommandTrigger: string;
  stackRoleRewards: boolean;
  roleRewards: LevelRoleReward[];
  cardAccentColor: string;
  cardBackgroundUrl?: string;
}

export interface CreditsSettings {
  enabled: boolean;
  currencyName: string;
  balanceCommandTrigger: string;
  transferCommandTrigger: string;
  transferEnabled: boolean;
  transferTaxPercent: number;
  minTransferAmount: number;
  dailyBonusEnabled: boolean;
  dailyCommandTrigger: string;
  dailyAmount: number;
  adminAddCommandTrigger?: string;
  adminRemoveCommandTrigger?: string;
  adminResetCommandTrigger?: string;
  adminRoleIds?: string[];
  logChannelId: string;
  cardThemeColor: string;
  cardBackgroundUrl?: string;
}

export interface SaySettings {
  enabled: boolean;
  commandTrigger: string;
  allowedRoleIds: string[];
  allowAdmins: boolean;
  deleteAuthorMessage: boolean;
  useEmbed: boolean;
  embedColor: string;
  ignoredChannelIds: string[];
}

export interface RulesPanelItem {
  id: string;
  emoji: string;
  title: string;
  description: string;
}

export interface RulesPanelSettings {
  channelId: string;
  title: string;
  description: string;
  color: string;
  embedColor?: string;
  thumbnailUrl: string;
  imageUrl: string;
  bannerUrl?: string;
  showServerIcon?: boolean;
  footerText: string;
  mentionRoleId: string;
  items: RulesPanelItem[];
}

export interface MemberEconomyRecord {
  guildId: string;
  userId: string;
  username: string;
  globalName: string;
  avatarUrl?: string;
  xp: number;
  level: number;
  totalMessages: number;
  voiceMinutes: number;
  credits: number;
  lastMessageXpAt?: number;
  lastDailyAt?: number;
  updatedAt: string;
}

export type CreditTransactionType =
  | 'admin_add'
  | 'admin_remove'
  | 'admin_set'
  | 'transfer'
  | 'daily'
  | 'reset_member'
  | 'reset_all';

export interface CreditTransactionRecord {
  id: string;
  guildId: string;
  type: CreditTransactionType;
  actorId: string;
  actorName: string;
  targetId: string;
  targetName: string;
  amount: number;
  taxAmount?: number;
  reason?: string;
  createdAt: string;
}

export interface VipPackage {
  id: string;
  name: string;
  description: string;
  durationDays: number; // 0 = lifetime
  discordRoleId: string;
  accentColor: string;
  active: boolean;
}

export interface MembershipSettings {
  vipStoreEnabled: boolean;
  storeTitle: string;
  storeDescription: string;
  storeColor: string;
  vipPanelChannelId: string;
  vipLogChannelId: string;
  packages: VipPackage[];
}

export type ProPlanTierId = 'pro_30' | 'pro_90' | 'pro_365' | 'pro_lifetime';

export interface ProPlanOption {
  id: ProPlanTierId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  durationDays: number; // 0 = lifetime
}

export interface GuildProLicense {
  guildId: string;
  active: boolean;
  planId: ProPlanTierId | 'free';
  planNameAr: string;
  planNameEn: string;
  activatedAt?: string | null;
  expiresAt?: string | null;
  lastOrderId?: string;
}

export interface MembershipOrder {
  id: string;
  kind: 'server_vip' | 'owner_pro';
  guildId: string;
  guildName: string;
  packageId: string;
  packageName: string;
  buyerDiscordId: string;
  buyerUsername: string;
  buyerGlobalName: string;
  durationDays: number;
  discordRoleId?: string;
  discordRoleName?: string;
  paymentMethodLabel?: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  roleAssigned?: boolean;
  roleAssignError?: string;
  createdAt: string;
  paidAt?: string | null;
  expiresAt?: string | null;
}

export interface AutoReplyRule {
  id: string;
  enabled: boolean;
  trigger: string;
  matchMode: 'exact' | 'contains';
  replyType: 'text' | 'image' | 'both';
  replyText: string;
  replyImageUrl?: string;
  channelId?: string;
  replyAsReply?: boolean;
}

export interface TicketSection {
  id: string;
  label: string;
  emoji: string;
  iconUrl?: string;
  description: string;
  categoryId: string;
  supportRoleId: string;
  buttonStyle: 'primary' | 'secondary' | 'success' | 'danger';
}

export type TicketPanelContentMode = 'both' | 'text' | 'image';
export type TicketPanelDisplayMode = 'buttons' | 'select_menu';

export interface WelcomeCardLayout {
  enabled: boolean;
  backgroundUrl: string;
  canvasWidth: number;
  canvasHeight: number;
  avatarX: number; // percentage 0..100
  avatarY: number; // percentage 0..100
  avatarSize: number; // percentage of canvas height 10..80
  avatarShape: 'circle' | 'rounded';
  avatarBorderColor: string;
  avatarBorderWidth: number; // px
  showUsername: boolean;
  usernameX: number; // percentage 0..100
  usernameY: number; // percentage 0..100
  usernameSize: number; // px scaled to 900px width
  usernameColor: string;
  usernameAlign: 'left' | 'center' | 'right';
  showText: boolean;
  customText: string;
  textX: number; // percentage 0..100
  textY: number; // percentage 0..100
  textSize: number; // px scaled to 900px width
  textColor: string;
  textAlign: 'left' | 'center' | 'right';
}

export interface SystemCommandOverride {
  customName?: string;
  customResponse?: string;
  allowedRoleIds?: string[];
  deleteInvocation?: boolean;
  durationMinutes?: number;
  defaultAmount?: number;
}

export type CustomCommandActionType =
  | 'reply_text'
  | 'reply_embed'
  | 'dm_user'
  | 'give_role'
  | 'remove_role'
  | 'toggle_role'
  | 'timeout_member'
  | 'kick_member'
  | 'ban_member'
  | 'clear_messages'
  | 'slowmode'
  | 'lock_channel'
  | 'unlock_channel'
  | 'announce_channel'
  | 'create_role'
  | 'create_channel'
  | 'create_role_and_channel'
  | 'ai_reply';

export type CommandRequiredPermission =
  | 'none'
  | 'manage_messages'
  | 'moderate_members'
  | 'kick_members'
  | 'ban_members'
  | 'manage_roles'
  | 'manage_channels'
  | 'administrator';

export type NameInputMode = 'none' | 'optional' | 'required';

export interface CustomCommand {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  actionType: CustomCommandActionType;
  responseTemplate: string;
  embedTitle?: string;
  embedColor?: string;
  targetRoleId?: string;
  targetChannelId?: string;
  targetCategoryId?: string;
  allowedRoleIds?: string[];
  requiredPermission: CommandRequiredPermission;
  durationMinutes?: number;
  amount?: number;
  deleteInvocation?: boolean;
  createdByAi?: boolean;
  // Advanced creator capabilities (roles, channels, custom permissions, optional/required name prompt)
  nameInputMode?: NameInputMode;
  namePromptText?: string;
  defaultTargetName?: string;
  channelPrivate?: boolean;
  channelReadOnly?: boolean;
  roleColor?: string;
  assignCreatedRole?: boolean;
}

export interface AiSystemCommandUpdate {
  sysName: string;
  enabled?: boolean;
  customName?: string;
  customResponse?: string;
  deleteInvocation?: boolean;
}

export interface AiCommandBatchResult {
  summary: string;
  newPrefix?: string;
  createCustomCommands: CustomCommand[];
  updateCustomCommands: Array<{
    matchName: string;
    patch: Partial<CustomCommand>;
  }>;
  deleteCustomCommandNames: string[];
  deleteAllCustomCommands?: boolean;
  disableAllSystemCommands?: boolean;
  updateSystemCommands: AiSystemCommandUpdate[];
  updatedConfig?: GuildConfig;
}

export interface GuildConfig {
  guildId: string;
  name: string;
  ownerUid: string;
  prefix: string;
  language: Language;
  welcomeEnabled: boolean;
  welcomeUseEmbed?: boolean;
  welcomeChannelId: string;
  welcomeMessage: string;
  welcomeCard?: WelcomeCardLayout;
  leaveEnabled: boolean;
  leaveChannelId: string;
  leaveMessage: string;
  autoRoleId: string;
  antiSpamEnabled: boolean;
  antiLinksEnabled: boolean;
  antiRaidEnabled: boolean;
  antiBanEvasionEnabled?: boolean;
  altAccountMinAgeDays?: number;
  banEvasionAction?: 'kick' | 'ban';
  antiNukeEnabled?: boolean;
  antiNukeThreshold?: number;
  antiNukeWindowSeconds?: number;
  antiNukeWhitelistIds?: string[];
  maxMentions: number;
  blockedWords: string[];
  punishmentMode: PunishmentMode;
  ticketPanelChannelId: string;
  ticketPanelDisplayMode: TicketPanelDisplayMode;
  ticketSelectPlaceholder?: string;
  ticketPanelUseEmbed: boolean;
  ticketPanelContentMode: TicketPanelContentMode;
  ticketPanelTitle: string;
  ticketPanelDescription: string;
  ticketPanelColor: string;
  ticketPanelBannerUrl: string;
  ticketInsideBannerUrl: string;
  ticketWelcomeMessage: string;
  ticketClaimEnabled: boolean;
  ticketClaimRoleIds?: string[];
  ticketManageRoleIds?: string[];
  ticketLogChannelId: string;
  ticketSections: TicketSection[];
  broadcastRelayEnabled: boolean;
  broadcastChannelId: string;
  broadcastTargetRoleId: string;
  broadcastRelayAsEmbed: boolean;
  autoLineEnabled?: boolean;
  autoLineChannelIds?: string[];
  autoLineImageUrl?: string;
  autoLineWidth?: number;
  autoLineHeight?: number;
  autoReplies?: AutoReplyRule[];
  autoRole?: AutoRoleSettings;
  tempVoice?: TempVoiceSettings;
  colors?: ColorsSettings;
  membership?: MembershipSettings;
  levels?: LevelsSettings;
  credits?: CreditsSettings;
  say?: SaySettings;
  rulesPanel?: RulesPanelSettings;
  logChannelId: string;
  webhookAlertUrl: string;
  enabledCommands: string[];
  commandOverrides: Record<string, SystemCommandOverride>;
  customCommands: CustomCommand[];
  createdAt?: string;
  updatedAt?: string;
}

export interface DiscordChannelItem {
  id: string;
  name: string;
  type: number; // 0 = text, 4 = category, 5 = announcement
  parentId?: string | null;
}

export interface DiscordRoleItem {
  id: string;
  name: string;
  color: string;
  position: number;
  managed: boolean;
}

export interface DiscordGuildSummary {
  id: string;
  name: string;
  iconUrl?: string | null;
  memberCount?: number;
  botInGuild: boolean;
  inviteUrl?: string;
}

export interface DiscordEmojiItem {
  id: string;
  name: string;
  animated: boolean;
  url: string;
  tag: string;
}

export interface GuildResources {
  textChannels: DiscordChannelItem[];
  voiceChannels?: DiscordChannelItem[];
  categories: DiscordChannelItem[];
  roles: DiscordRoleItem[];
  emojis?: DiscordEmojiItem[];
  memberCount: number;
}

export interface AuditLogEntry {
  id: string;
  guildId: string;
  ownerUid: string;
  eventType: string;
  actor: string;
  target?: string;
  details: string;
  severity: LogSeverity;
  channel?: string;
  createdAt: string;
}

export interface RolePermissionRule {
  id: string;
  guildId: string;
  ownerUid: string;
  roleName: string;
  discordRoleId?: string;
  colorHex?: string;
  permissions: PermissionKey[];
  updatedAt: string;
}

export interface BroadcastCampaign {
  id: string;
  guildId: string;
  ownerUid: string;
  title: string;
  message: string;
  targetType: 'all' | 'role' | 'channel';
  targetLabel?: string;
  sentCount: number;
  status: 'sent' | 'scheduled' | 'draft';
  createdAt: string;
}

export interface DiscordUserSession {
  id: string;
  username: string;
  globalName: string;
  avatarUrl?: string;
  roleName: string;
  isSiteOwner?: boolean;
  guilds: DiscordGuildSummary[];
}

export type BotPresenceStatus = 'online' | 'idle' | 'dnd' | 'invisible';

export type BotActivityType =
  | 'none'
  | 'custom'
  | 'playing'
  | 'streaming'
  | 'listening'
  | 'watching'
  | 'competing';

export interface BotPresenceConfig {
  status: BotPresenceStatus;
  activityType: BotActivityType;
  storyText: string;
  streamUrl?: string;
}

export interface HostedBotSummary {
  id: string;
  ownerDiscordId: string;
  ownerUsername: string;
  name: string;
  botId?: string;
  botTag?: string;
  avatarUrl?: string;
  guildCount: number;
  guildIds: string[];
  inviteUrl?: string;
  enabled: boolean;
  connected: boolean;
  hasToken: boolean;
  tokenPreview: string;
  lastError?: string;
  presence: BotPresenceConfig;
  createdAt: string;
  updatedAt: string;
}

export interface MainBotAdminView {
  connected: boolean;
  botId?: string;
  botTag?: string;
  username?: string;
  avatarUrl?: string;
  guildCount: number;
  inviteUrl?: string;
  hasCustomToken: boolean;
  envTokenConfigured: boolean;
  tokenPreview: string;
  lastError?: string;
  presence: BotPresenceConfig;
}

export interface PlatformSettings {
  customBotAccess: 'pro_only' | 'all';
}

export interface OwnerServerEntry {
  id: string;
  name: string;
  iconUrl?: string | null;
  memberCount: number;
  handledBy: 'main' | 'custom';
  botTag?: string;
  proLicense: GuildProLicense;
}

export interface OwnerGuildMemberOption {
  id: string;
  username: string;
  globalName: string;
  avatarUrl?: string | null;
}

export interface OwnerOverviewResponse {
  mainBot: MainBotAdminView;
  platformSettings: PlatformSettings;
  servers: OwnerServerEntry[];
  customBots: HostedBotSummary[];
  orders: MembershipOrder[];
  stats: {
    totalServers: number;
    proServers: number;
    grantedMemberships: number;
    activeMemberGrants: number;
    activeCustomBots: number;
  };
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  text: string;
}
