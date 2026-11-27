import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import type { BotActivityType, BotPresenceConfig, BotPresenceStatus, Language } from '../types';

interface BotPresenceEditorProps {
  lang: Language;
  presence: BotPresenceConfig;
  onChangePresence: (next: BotPresenceConfig) => void;
  username: string;
  onChangeUsername: (name: string) => void;
  avatarUrl: string;
  onChangeAvatarUrl: (url: string) => void;
  onUploadImage: (file: File) => Promise<string | null>;
  previewTag?: string;
}

const STATUS_OPTIONS: Array<{
  value: BotPresenceStatus;
  labelAr: string;
  labelEn: string;
  dotClass: string;
}> = [
  { value: 'online', labelAr: 'متصل (Online)', labelEn: 'Online', dotClass: 'bg-emerald-400' },
  { value: 'idle', labelAr: 'خامل (Idle)', labelEn: 'Idle', dotClass: 'bg-amber-400' },
  { value: 'dnd', labelAr: 'عدم الإزعاج (DND)', labelEn: 'Do Not Disturb', dotClass: 'bg-rose-500' },
  { value: 'invisible', labelAr: 'مخفي (Invisible)', labelEn: 'Invisible', dotClass: 'bg-slate-500' },
];

const ACTIVITY_OPTIONS: Array<{
  value: BotActivityType;
  labelAr: string;
  labelEn: string;
  prefixAr: string;
  prefixEn: string;
}> = [
  { value: 'custom', labelAr: 'Story Text (حالة مخصصة)', labelEn: 'Story Text (Custom)', prefixAr: '', prefixEn: '' },
  { value: 'playing', labelAr: 'يلعب (Playing)', labelEn: 'Playing', prefixAr: 'يلعب ', prefixEn: 'Playing ' },
  { value: 'streaming', labelAr: 'بث مباشر (Streaming)', labelEn: 'Streaming', prefixAr: 'يبث ', prefixEn: 'Streaming ' },
  { value: 'listening', labelAr: 'يستمع إلى (Listening)', labelEn: 'Listening', prefixAr: 'يستمع إلى ', prefixEn: 'Listening to ' },
  { value: 'watching', labelAr: 'يشاهد (Watching)', labelEn: 'Watching', prefixAr: 'يشاهد ', prefixEn: 'Watching ' },
  { value: 'competing', labelAr: 'يتنافس في (Competing)', labelEn: 'Competing', prefixAr: 'يتنافس في ', prefixEn: 'Competing in ' },
  { value: 'none', labelAr: 'بدون نشاط', labelEn: 'No Activity', prefixAr: '', prefixEn: '' },
];

export function BotPresenceEditor({
  lang,
  presence,
  onChangePresence,
  username,
  onChangeUsername,
  avatarUrl,
  onChangeAvatarUrl,
  onUploadImage,
  previewTag,
}: BotPresenceEditorProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const selectedStatus = STATUS_OPTIONS.find((s) => s.value === presence.status) || STATUS_OPTIONS[0];
  const selectedAct = ACTIVITY_OPTIONS.find((a) => a.value === presence.activityType) || ACTIVITY_OPTIONS[0];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await onUploadImage(file);
      if (url) onChangeAvatarUrl(url);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Discord Bot Card Preview */}
      <div className="bg-[#08070F] border border-purple-950/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={username || 'Bot'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-purple-800/70"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-purple-950 border border-purple-800/70 flex items-center justify-center font-bold text-purple-200">
                {(username || previewTag || 'Z').slice(0, 1).toUpperCase()}
              </div>
            )}
            <span
              className={`absolute bottom-0 end-0 w-3.5 h-3.5 rounded-full border-2 border-[#08070F] ${selectedStatus.dotClass}`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white truncate">
                {username || previewTag || 'Zyro Bot'}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#5865F2] text-white text-[10px] font-bold">APP</span>
            </div>
            <div className="text-xs text-slate-300 mt-0.5 truncate">
              {presence.activityType === 'none' || !presence.storyText.trim()
                ? lang === 'ar'
                  ? selectedStatus.labelAr
                  : selectedStatus.labelEn
                : `${lang === 'ar' ? selectedAct.prefixAr : selectedAct.prefixEn}${presence.storyText}`}
            </div>
          </div>
        </div>
        <span className="text-[11px] text-slate-500">
          {lang === 'ar' ? 'معاينة البوت داخل الديسكورد' : 'Live Discord Presence Preview'}
        </span>
      </div>

      {/* Connection Status */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-slate-300">
          {lang === 'ar' ? 'حالة الاتصال' : 'Connection Status'}
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {STATUS_OPTIONS.map((opt) => {
            const active = presence.status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangePresence({ ...presence, status: opt.value })}
                className={`px-3 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-white'
                    : 'bg-[#08070F] border-purple-950/70 text-slate-300 hover:border-purple-800'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dotClass}`} />
                <span className="truncate">{lang === 'ar' ? opt.labelAr : opt.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Activity & Story Text */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'نوع النشاط / القصة' : 'Activity Type'}
          </label>
          <select
            value={presence.activityType}
            onChange={(e) =>
              onChangePresence({ ...presence, activityType: e.target.value as BotActivityType })
            }
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 focus:outline-none focus:border-[#7C3AED]"
          >
            {ACTIVITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'ar' ? opt.labelAr : opt.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'نص الـ Story Text / الحالة' : 'Story Text / Status Text'}
          </label>
          <input
            type="text"
            maxLength={128}
            disabled={presence.activityType === 'none'}
            value={presence.storyText}
            onChange={(e) => onChangePresence({ ...presence, storyText: e.target.value })}
            placeholder={lang === 'ar' ? 'مثال: التحكم بالسيرفر · /help' : 'e.g., Managing server · /help'}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED] disabled:opacity-50"
          />
        </div>
      </div>

      {presence.activityType === 'streaming' && (
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'رابط البث (Twitch أو YouTube)' : 'Stream URL (Twitch or YouTube)'}
          </label>
          <input
            type="url"
            dir="ltr"
            value={presence.streamUrl || ''}
            onChange={(e) => onChangePresence({ ...presence, streamUrl: e.target.value })}
            placeholder="https://twitch.tv/username"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
          />
        </div>
      )}

      {/* Bot Name & Avatar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-purple-950/60">
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'اسم البوت (Username)' : 'Bot Username'}
          </label>
          <input
            type="text"
            maxLength={32}
            value={username}
            onChange={(e) => onChangeUsername(e.target.value)}
            placeholder={previewTag || 'Zyro Bot'}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'صورة البوت (رابط أو رفع صورة)' : 'Bot Avatar (URL or Upload)'}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              dir="ltr"
              value={avatarUrl}
              onChange={(e) => onChangeAvatarUrl(e.target.value)}
              placeholder="https://... or /uploads/banners/..."
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#08070F] border border-purple-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#7C3AED]"
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#191529] border border-purple-900/80 hover:border-[#7C3AED] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{uploading ? (lang === 'ar' ? 'رفع...' : 'Uploading...') : lang === 'ar' ? 'رفع' : 'Upload'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
