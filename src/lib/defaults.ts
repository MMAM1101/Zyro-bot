import type {
  AutoRoleSettings,
  BotPresenceConfig,
  ColorsSettings,
  CreditsSettings,
  GuildConfig,
  LevelsSettings,
  MembershipSettings,
  ProPlanOption,
  RulesPanelSettings,
  SaySettings,
  TempVoiceSettings,
  WelcomeCardLayout,
} from '../types';

export function createDefaultBotPresence(): BotPresenceConfig {
  return {
    status: 'online',
    activityType: 'custom',
    storyText: 'Zyro · التحكم بالسيرفر',
    streamUrl: '',
  };
}

export const AVAILABLE_SYSTEM_COMMANDS = [
  { name: 'ban', descAr: 'حظر عضو مع سبب محدد', descEn: 'Ban member with reason' },
  { name: 'kick', descAr: 'طرد عضو من السيرفر', descEn: 'Kick member from server' },
  { name: 'mute', descAr: 'إسكات عضو مؤقتاً (Timeout)', descEn: 'Timeout member temporarily' },
  { name: 'clear', descAr: 'مسح عدد محدد من الرسائل', descEn: 'Bulk delete channel messages' },
  { name: 'lock', descAr: 'قفل الروم ومنع الكتابة', descEn: 'Lock current channel' },
  { name: 'unlock', descAr: 'فتح الروم للأعضاء', descEn: 'Unlock current channel' },
  { name: 'role', descAr: 'إعطاء أو سحب رتبة من عضو', descEn: 'Add or remove member role' },
  { name: 'userinfo', descAr: 'عرض بيانات العضو وتاريخ الانضمام', descEn: 'Show user profile and join date' },
  { name: 'serverinfo', descAr: 'إحصائيات السيرفر والرتب', descEn: 'Show guild statistics' },
];

export function createDefaultWelcomeCardLayout(): WelcomeCardLayout {
  return {
    enabled: false,
    backgroundUrl: '',
    canvasWidth: 900,
    canvasHeight: 420,
    avatarX: 22,
    avatarY: 50,
    avatarSize: 44,
    avatarShape: 'circle',
    avatarBorderColor: '#A78BFA',
    avatarBorderWidth: 4,
    showUsername: true,
    usernameX: 64,
    usernameY: 40,
    usernameSize: 38,
    usernameColor: '#FFFFFF',
    usernameAlign: 'center',
    showText: true,
    customText: 'نورت {server}',
    textX: 64,
    textY: 58,
    textSize: 24,
    textColor: '#E2E8F0',
    textAlign: 'center',
  };
}

export function createDefaultAutoRoleSettings(): AutoRoleSettings {
  return {
    enabled: false,
    humanRoleIds: [],
    botRoleIds: [],
    delaySeconds: 0,
    ignoreBots: true,
    restoreOnRejoin: false,
    logChannelId: '',
    selfRoleChannelId: '',
    selfRoleTitle: 'اختر رتبك',
    selfRoleDescription: 'اختر الرتبة اللي تبيها من تحت',
    selfRoleDisplayMode: 'select_menu',
    selfRoleMultiSelect: true,
    selfRoleUseEmbed: true,
    selfRoleColor: '#7C3AED',
    selfRoleItems: [],
  };
}

export function createDefaultTempVoiceSettings(): TempVoiceSettings {
  return {
    enabled: false,
    creatorChannelId: '',
    creatorChannelName: 'create voice',
    categoryId: '',
    roomNameTemplate: '{user} Voice',
    defaultUserLimit: 0,
    defaultBitrate: 64000,
    defaultPrivate: false,
    sendControlPanel: true,
    controlChannelId: '',
    deleteDelaySeconds: 2,
    panelTitle: 'التحكم بالروم الصوتي',
    panelDescription: 'عدّل إعدادات رومك من القائمة تحت',
    panelColor: '#7C3AED',
    staffRoleIds: [],
  };
}

export function createDefaultColorsSettings(): ColorsSettings {
  return {
    enabled: false,
    channelId: '',
    imageUrl: '',
    title: 'ألوان السيرفر',
    description: 'اختر رقم اللون من القائمة تحت',
    useEmbed: false,
    embedColor: '#7C3AED',
    placeholder: 'اختر رقم اللون...',
    rolePrefix: 'Color ',
    items: [
      { id: 'c_1', number: '1', label: 'بنفسجي', hex: '#7C3AED', roleId: '' },
      { id: 'c_2', number: '2', label: 'أزرق', hex: '#3B82F6', roleId: '' },
      { id: 'c_3', number: '3', label: 'أحمر', hex: '#EF4444', roleId: '' },
      { id: 'c_4', number: '4', label: 'أخضر', hex: '#10B981', roleId: '' },
      { id: 'c_5', number: '5', label: 'ذهبي', hex: '#F59E0B', roleId: '' },
      { id: 'c_6', number: '6', label: 'وردي', hex: '#EC4899', roleId: '' },
      { id: 'c_7', number: '7', label: 'سماوي', hex: '#06B6D4', roleId: '' },
      { id: 'c_8', number: '8', label: 'أبيض', hex: '#F8FAFC', roleId: '' },
    ],
  };
}

export const ZYRO_PRO_PLANS: ProPlanOption[] = [
  {
    id: 'pro_30',
    nameAr: 'Zyro Pro — شهر واحد',
    nameEn: 'Zyro Pro — 1 Month',
    descAr: 'عضوية Zyro Pro الكاملة وتخصيص متقدم لمدة 30 يوماً',
    descEn: 'Full Zyro Pro features and advanced customization for 30 days',
    durationDays: 30,
  },
  {
    id: 'pro_90',
    nameAr: 'Zyro Pro — 3 أشهر',
    nameEn: 'Zyro Pro — 3 Months',
    descAr: 'تفعيل كامل مزايا Pro لمدة 90 يوماً',
    descEn: 'Full Pro features for 90 days',
    durationDays: 90,
  },
  {
    id: 'pro_365',
    nameAr: 'Zyro Pro — سنة كاملة',
    nameEn: 'Zyro Pro — 1 Year',
    descAr: 'تفعيل سنوي كامل للسيرفر لمدة 365 يوماً',
    descEn: 'Full annual activation for your server for 365 days',
    durationDays: 365,
  },
  {
    id: 'pro_lifetime',
    nameAr: 'Zyro Pro — مدى الحياة',
    nameEn: 'Zyro Pro — Lifetime',
    descAr: 'تفعيل جميع مزايا Pro بشكل دائم لهذا السيرفر',
    descEn: 'Permanently unlock all Pro features for this server',
    durationDays: 0,
  },
];

export function createDefaultMembershipSettings(): MembershipSettings {
  return {
    vipStoreEnabled: false,
    storeTitle: 'العضويات الفاخرة (VIP)',
    storeDescription: 'عضويات خاصة ومميزة يتم منحها من قبل إدارة ومالك الموقع.',
    storeColor: '#7C3AED',
    vipPanelChannelId: '',
    vipLogChannelId: '',
    packages: [
      {
        id: 'vip_gold',
        name: 'عضوية VIP الشهرية',
        description: 'رتبة مميزة في السيرفر مع صلاحيات حصرية لمدة 30 يوماً',
        durationDays: 30,
        discordRoleId: '',
        accentColor: '#7C3AED',
        active: true,
      },
    ],
  };
}

export function createDefaultLevelsSettings(): LevelsSettings {
  return {
    enabled: true,
    levelUpChannelId: '',
    levelUpMessage: '🎉 مبروك {user}! ارتقيت إلى **المستوى {level}** بتفاعلك في السيرفر!',
    xpPerMessage: 15,
    messageCooldownSeconds: 0,
    xpPerVoiceMinute: 10,
    ignoredChannelIds: [],
    ignoredRoleIds: [],
    rankCommandTrigger: '-لفل',
    stackRoleRewards: true,
    roleRewards: [],
    cardAccentColor: '#7C3AED',
    cardBackgroundUrl: '',
  };
}

export function createDefaultCreditsSettings(): CreditsSettings {
  return {
    enabled: true,
    currencyName: 'كوينز',
    balanceCommandTrigger: '-رصيدي',
    transferCommandTrigger: '-تحويل',
    transferEnabled: true,
    transferTaxPercent: 0,
    minTransferAmount: 1,
    dailyBonusEnabled: true,
    dailyCommandTrigger: '-راتب',
    dailyAmount: 100,
    adminAddCommandTrigger: '-اعطاء',
    adminRemoveCommandTrigger: '-خصم',
    adminResetCommandTrigger: '-تصفير_رصيد',
    adminRoleIds: [],
    logChannelId: '',
    cardThemeColor: '#7C3AED',
    cardBackgroundUrl: '',
  };
}

export function createDefaultSaySettings(): SaySettings {
  return {
    enabled: true,
    commandTrigger: '-قول',
    allowedRoleIds: [],
    allowAdmins: true,
    deleteAuthorMessage: true,
    useEmbed: false,
    embedColor: '#7C3AED',
    ignoredChannelIds: [],
  };
}

export function createDefaultRulesPanelSettings(): RulesPanelSettings {
  return {
    channelId: '',
    title: 'قوانين السيرفر',
    description: 'يرجى الالتزام بجميع القوانين أدناه لضمان تجربة محترمة وآمنة للجميع.',
    color: '#7C3AED',
    thumbnailUrl: '',
    imageUrl: '',
    footerText: 'إدارة السيرفر · يرجى الالتزام الدائم',
    mentionRoleId: '',
    items: [
      {
        id: 'rule_1',
        emoji: '🛡️',
        title: 'الاحترام المتبادل',
        description: 'يُمنع السب أو الإساءة أو الاستفزاز بجميع أشكاله داخل الرومات الكتابية والصوتية.',
      },
      {
        id: 'rule_2',
        emoji: '🚫',
        title: 'منع النشر والروابط',
        description: 'يُمنع نشر روابط السيرفرات الخارجية أو الإعلانات أو السبام بدون إذن الإدارة.',
      },
    ],
  };
}

export function createDefaultGuildConfig(guildId: string, name: string, ownerUid: string): GuildConfig {
  return {
    guildId,
    name,
    ownerUid,
    prefix: '!',
    language: 'ar',
    welcomeEnabled: true,
    welcomeUseEmbed: false,
    welcomeChannelId: '',
    welcomeMessage: 'هلا والله {user}، نورت {server}',
    welcomeCard: createDefaultWelcomeCardLayout(),
    leaveEnabled: false,
    leaveChannelId: '',
    leaveMessage: 'طلع {user} من السيرفر',
    autoRoleId: '',
    antiSpamEnabled: true,
    antiLinksEnabled: true,
    antiRaidEnabled: false,
    antiBanEvasionEnabled: false,
    altAccountMinAgeDays: 7,
    banEvasionAction: 'kick',
    antiNukeEnabled: false,
    antiNukeThreshold: 3,
    antiNukeWindowSeconds: 15,
    antiNukeWhitelistIds: [],
    maxMentions: 5,
    blockedWords: [],
    punishmentMode: 'mute',
    ticketPanelChannelId: '',
    ticketPanelDisplayMode: 'buttons',
    ticketSelectPlaceholder: 'اختر القسم...',
    ticketPanelUseEmbed: true,
    ticketPanelContentMode: 'both',
    ticketPanelTitle: 'التذاكر',
    ticketPanelDescription: 'اختر القسم اللي تحتاجه من تحت',
    ticketPanelColor: '#7C3AED',
    ticketPanelBannerUrl: '',
    ticketInsideBannerUrl: '',
    ticketWelcomeMessage: 'هلا بك، اكتب مشكلتك وبيرد عليك الدعم',
    ticketClaimEnabled: true,
    ticketClaimRoleIds: [],
    ticketManageRoleIds: [],
    ticketLogChannelId: '',
    ticketSections: [
      {
        id: 'sec_support',
        label: 'دعم فني',
        emoji: '🛠️',
        iconUrl: '',
        description: '',
        categoryId: '',
        supportRoleId: '',
        buttonStyle: 'primary',
      },
      {
        id: 'sec_reports',
        label: 'بلاغات',
        emoji: '🛡️',
        iconUrl: '',
        description: '',
        categoryId: '',
        supportRoleId: '',
        buttonStyle: 'danger',
      },
    ],
    broadcastRelayEnabled: false,
    broadcastChannelId: '',
    broadcastTargetRoleId: '',
    broadcastRelayAsEmbed: false,
    autoLineEnabled: false,
    autoLineChannelIds: [],
    autoLineImageUrl: '',
    autoLineWidth: 0,
    autoLineHeight: 0,
    autoReplies: [],
    autoRole: createDefaultAutoRoleSettings(),
    tempVoice: createDefaultTempVoiceSettings(),
    colors: createDefaultColorsSettings(),
    membership: createDefaultMembershipSettings(),
    levels: createDefaultLevelsSettings(),
    credits: createDefaultCreditsSettings(),
    say: createDefaultSaySettings(),
    rulesPanel: createDefaultRulesPanelSettings(),
    logChannelId: '',
    webhookAlertUrl: '',
    enabledCommands: AVAILABLE_SYSTEM_COMMANDS.map((c) => c.name),
    commandOverrides: {},
    customCommands: [],
  };
}
