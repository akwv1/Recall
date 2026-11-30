export type KeepFor = '24h' | '3d' | '7d' | '30d' | 'forever' | 'custom';
export type CustomShelfLife =
  | { mode: 'duration'; amount: number; unit: 'hours' | 'days' }
  | { mode: 'date'; date: string };
export type Moment = {
  id: string; name: string; days: number[]; startTime: string; endTime: string;
  allDay: boolean; order: number;
};
export type Theme = 'light' | 'dark';
export type AccentTheme = 'warm-paper' | 'sage-studio' | 'midnight-slate' | 'soft-lavender';
export type ChecklistItem = { id: string; text: string; done: boolean };
export type SavedItem = {
  id: string; kind: 'note' | 'link' | 'photo'; title: string; text?: string;
  checklist?: ChecklistItem[];
  url?: string; thumbnailUrl?: string; photoDataUrl?: string; tagId?: string;
  keepFor: KeepFor; customShelfLife?: CustomShelfLife; createdAt: string;
  expiresAt?: string; archivedAt?: string; archivedReason?: string;
};
export type Tag = { id: string; name: string; color: string; triggerKeywords: string[]; contextMoments: string[]; shareCode?: string };
export type Profile = {
  displayName: string; avatar?: string; collageEnabled?: boolean; collageTagIds?: string[];
  syncCode?: string; customColors?: string[];
  defaultKeepFor: KeepFor; defaultCustomShelfLife?: CustomShelfLife;
  theme: Theme; accentTheme: AccentTheme;
};

export type Vault = { items: SavedItem[]; tags: Tag[]; profile: Profile; moments: Moment[] };
export const STORAGE_KEY = 'recall-vault-v1';
export const COLORS = [
  '#D99A78', '#E7C66D', '#A5C58F', '#7FAE9C', '#8FB7C8', '#9BAED1',
  '#B5A0CE', '#D39AAF', '#D98684', '#B6A78E', '#83B3B4', '#E5A17E',
];
export const ACCENT_THEMES: { id: AccentTheme; label: string; light: string; dark: string }[] = [
  { id: 'warm-paper', label: 'Warm Paper', light: '#FAF8F5', dark: '#141413' },
  { id: 'sage-studio', label: 'Sage Studio', light: '#F4F7F1', dark: '#111714' },
  { id: 'midnight-slate', label: 'Midnight Slate', light: '#F2F5F9', dark: '#10151D' },
  { id: 'soft-lavender', label: 'Soft Lavender', light: '#F7F4FA', dark: '#17131D' },
];
export const WEEKDAYS = [
  { id: 0, short: 'Sun', label: 'Sunday' },
  { id: 1, short: 'Mon', label: 'Monday' },
  { id: 2, short: 'Tue', label: 'Tuesday' },
  { id: 3, short: 'Wed', label: 'Wednesday' },
  { id: 4, short: 'Thu', label: 'Thursday' },
  { id: 5, short: 'Fri', label: 'Friday' },
  { id: 6, short: 'Sat', label: 'Saturday' },
];
export const DEFAULT_MOMENTS: Moment[] = [
  { id: 'morning', name: 'Morning Briefing', days: [1, 2, 3, 4, 5], startTime: '05:00', endTime: '11:00', allDay: false, order: 0 },
  { id: 'errands', name: 'Running Errands', days: [1, 2, 3, 4, 5], startTime: '11:00', endTime: '19:00', allDay: false, order: 1 },
  { id: 'free-time', name: '15 Minute Freetime', days: [1, 2, 3, 4, 5], startTime: '19:00', endTime: '05:00', allDay: false, order: 2 },
  { id: 'weekend', name: 'Weekend Plans', days: [0, 6], startTime: '00:00', endTime: '00:00', allDay: true, order: 3 },
];
export const starterTags: Tag[] = [
  { id: 'errand', name: 'Errand', color: '#D99A78', triggerKeywords: ['buy', 'pick up', 'return', 'grocery', 'pharmacy'], contextMoments: ['errands'] },
  { id: 'gift', name: 'Gift idea', color: '#E7C66D', triggerKeywords: ['flowers', 'gift', 'birthday', 'present'], contextMoments: ['errands', 'weekend'] },
  { id: 'work', name: 'School or work', color: '#8FB7C8', triggerKeywords: ['work', 'school', 'meeting', 'project', 'class'], contextMoments: ['morning', 'free-time'] },
  { id: 'watch', name: 'Watch / Read', color: '#B5A0CE', triggerKeywords: ['youtube.com', 'video', 'article', 'read', 'watch', 'podcast', 'youtu.be'], contextMoments: ['free-time', 'weekend'] },
  { id: 'ask', name: 'Ask someone', color: '#A5C58F', triggerKeywords: ['ask', 'tell', 'remind', 'call', 'text'], contextMoments: ['morning', 'errands'] },
];
export const defaults: Vault = {
  items: [],
  tags: starterTags,
  moments: DEFAULT_MOMENTS,
  profile: {
    displayName: 'Name',
    defaultKeepFor: '7d',
    theme: 'light',
    accentTheme: 'warm-paper',
  },
};
const keepForValues: KeepFor[] = ['24h', '3d', '7d', '30d', 'forever', 'custom'];
const accentThemeValues = new Set<AccentTheme>(['warm-paper', 'sage-studio', 'midnight-slate', 'soft-lavender']);
type UnknownRecord = Record<string, unknown>;
function record(value: unknown): UnknownRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as UnknownRecord
    : undefined;
}
function validDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
function parseCustomShelfLife(value: unknown): CustomShelfLife | undefined {
  const custom = record(value);
  if (custom?.mode === 'duration') {
    if (
      typeof custom.amount === 'number' &&
      Number.isFinite(custom.amount) &&
      custom.amount >= 1 &&
      custom.amount <= 87600 &&
      (custom.unit === 'hours' || custom.unit === 'days')
    ) {
      return { mode: 'duration', amount: custom.amount, unit: custom.unit };
    }
    return undefined;
  }
  if (custom?.mode === 'date' && typeof custom.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(custom.date)) {
    const normalized = new Date(`${custom.date}T00:00:00.000Z`);
    if (Number.isFinite(normalized.getTime()) && normalized.toISOString().slice(0, 10) === custom.date) {
      return { mode: 'date', date: custom.date };
    }
  }
  return undefined;
}
function cloneMoments(moments: Moment[]): Moment[] {
  return moments.map(moment => ({ ...moment, days: [...moment.days] }));
}
function parseMoments(value: unknown): Moment[] {
  if (value === undefined) return cloneMoments(DEFAULT_MOMENTS);
  if (!Array.isArray(value)) throw new Error('The backup contains an invalid moment list.');
  const ids = new Set<string>();
  return value.map((value, index) => {
    const moment = record(value);
    if (
      !moment ||
      typeof moment.id !== 'string' ||
      !moment.id.trim() ||
      ids.has(moment.id) ||
      typeof moment.name !== 'string' ||
      !moment.name.trim() ||
      !Array.isArray(moment.days) ||
      !moment.days.every(day => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6) ||
      typeof moment.startTime !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(moment.startTime) ||
      typeof moment.endTime !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(moment.endTime) ||
      typeof moment.allDay !== 'boolean'
    ) {
      throw new Error(`The backup contains an invalid moment (${index + 1}).`);
    }
    ids.add(moment.id);
    return {
      id: moment.id,
      name: moment.name.trim(),
      days: [...new Set(moment.days as number[])],
      startTime: moment.startTime,
      endTime: moment.endTime,
      allDay: moment.allDay,
      order: Number.isInteger(moment.order) ? Number(moment.order) : index,
    };
  }).sort((a, b) => a.order - b.order);
}
export function parseBackup(value: unknown): Vault {
  const root = record(value);
  const data = record(root?.vault) || root;
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.tags)) {
    throw new Error('This file does not look like a Recall backup.');
  }
  const moments = parseMoments(data.moments);
  const momentIds = new Set(moments.map(moment => moment.id));
  const legacyMomentIds = new Map(DEFAULT_MOMENTS.map(moment => [moment.name, moment.id]));
  const tags = data.tags.map((value, index): Tag => {
    const tag = record(value);
    if (
      !tag ||
      typeof tag.id !== 'string' ||
      typeof tag.name !== 'string' ||
      !tag.name.trim() ||
      typeof tag.color !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(tag.color) ||
      !Array.isArray(tag.triggerKeywords) ||
      !tag.triggerKeywords.every(keyword => typeof keyword === 'string') ||
      !Array.isArray(tag.contextMoments) ||
      !tag.contextMoments.every(moment => typeof moment === 'string')
    ) {
      throw new Error(`The backup contains an invalid tag (${index + 1}).`);
    }
    return {
      id: tag.id,
      name: tag.name.trim(),
      color: tag.color,
      triggerKeywords: tag.triggerKeywords.map(keyword => (keyword as string).trim()).filter(Boolean),
      shareCode: typeof tag.shareCode === 'string' && tag.shareCode.trim() ? tag.shareCode.trim().toUpperCase() : undefined,
      contextMoments: [...new Set((tag.contextMoments as string[])
        .map(momentId => momentIds.has(momentId) ? momentId : legacyMomentIds.get(momentId))
        .filter((momentId): momentId is string => !!momentId && momentIds.has(momentId)))],
    };
  });
  const tagIds = new Set(tags.map(tag => tag.id));
  const items = data.items.map((value, index): SavedItem => {
    const item = record(value);
    if (
      !item ||
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      !['note', 'link', 'photo'].includes(String(item.kind)) ||
      typeof item.keepFor !== 'string' ||
      !keepForValues.includes(item.keepFor as KeepFor) ||
      !validDate(item.createdAt) ||
      (item.text !== undefined && typeof item.text !== 'string') ||
      (item.expiresAt !== undefined && !validDate(item.expiresAt)) ||
      (item.archivedAt !== undefined && !validDate(item.archivedAt))
    ) {
      throw new Error(`The backup contains an invalid memory (${index + 1}).`);
    }
    const kind = item.kind as SavedItem['kind'];
    const customShelfLife = parseCustomShelfLife(item.customShelfLife);
    if (
      (item.customShelfLife !== undefined && !customShelfLife) ||
      (item.keepFor === 'custom' && !customShelfLife)
    ) {
      throw new Error(`The backup contains an invalid custom shelf life (memory ${index + 1}).`);
    }
    const url = kind === 'link' && typeof item.url === 'string' ? safeUrl(item.url) : undefined;
    if (kind === 'link' && !url) {
      throw new Error(`The backup contains a link that is not a valid http or https URL (memory ${index + 1}).`);
    }
    const photoDataUrl = kind === 'photo' && typeof item.photoDataUrl === 'string' &&
      /^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(item.photoDataUrl)
      ? item.photoDataUrl
      : undefined;
    if (kind === 'photo' && !photoDataUrl) {
      throw new Error(`The backup contains an invalid photo (memory ${index + 1}).`);
    }
    const thumbnailUrl = typeof item.thumbnailUrl === 'string' ? safeUrl(item.thumbnailUrl) : undefined;
    return {
      id: item.id,
      kind,
      title: item.title,
      text: item.text as string | undefined,
      checklist: Array.isArray(item.checklist)
        ? item.checklist
         .map((entry) => {
           const row = record(entry);
           if (!row || typeof row.id !== 'string' || typeof row.text !== 'string') return null;
           return { id: row.id, text: row.text.slice(0, 140), done: Boolean(row.done) };
         })
         .filter((entry): entry is ChecklistItem => entry !== null)
        : undefined,
      url,
      thumbnailUrl,
      photoDataUrl,
      tagId: typeof item.tagId === 'string' && tagIds.has(item.tagId) ? item.tagId : undefined,
      keepFor: item.keepFor as KeepFor,
      customShelfLife,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt as string | undefined,
      archivedAt: item.archivedAt as string | undefined,
      archivedReason: item.archivedReason === 'expired' ? 'expired' : item.archivedAt ? 'done' : undefined,
    };
  });
  const profile = record(data.profile);
  if (!profile) throw new Error('The backup is missing its profile settings.');
  const defaultCustomShelfLife = parseCustomShelfLife(profile.defaultCustomShelfLife);
  if (
    (profile.defaultCustomShelfLife !== undefined && !defaultCustomShelfLife) ||
    (profile.defaultKeepFor === 'custom' && !defaultCustomShelfLife)
  ) {
    throw new Error('The backup contains an invalid default custom shelf life.');
  }
  return {
    items,
    tags,
    moments,
    profile: {
      displayName: typeof profile.displayName === 'string' ? profile.displayName.slice(0, 32) : defaults.profile.displayName,
      avatar: typeof profile.avatar === 'string' && profile.avatar.startsWith('data:image/') ? profile.avatar : undefined,
      syncCode: typeof profile.syncCode === 'string' && profile.syncCode.trim() ? profile.syncCode.trim().toUpperCase() : undefined,
      customColors: Array.isArray(profile.customColors) ? profile.customColors.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) : undefined,
      collageEnabled: profile.collageEnabled === false ? false : true,
      collageTagIds: Array.isArray(profile.collageTagIds)
        ? profile.collageTagIds.filter((id): id is string => typeof id === 'string')
        : [],
      defaultKeepFor: keepForValues.includes(profile.defaultKeepFor as KeepFor) ? profile.defaultKeepFor as KeepFor : defaults.profile.defaultKeepFor,
      defaultCustomShelfLife,
      theme: profile.theme === 'dark' ? 'dark' : 'light',
      accentTheme: accentThemeValues.has(profile.accentTheme as AccentTheme) ? profile.accentTheme as AccentTheme : 'warm-paper',
    },
  };
}
export function readVault(): Vault {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {
      ...defaults,
      items: [],
      tags: starterTags.map(tag => ({ ...tag, triggerKeywords: [...tag.triggerKeywords], contextMoments: [...tag.contextMoments] })),
      moments: cloneMoments(DEFAULT_MOMENTS),
      profile: { ...defaults.profile },
    };
    return parseBackup(JSON.parse(raw));
  } catch { return defaults; }
}
export function persistVault(vault: Vault) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(vault)); return true; }
  catch { return false; }
}
export function autoTag(input: string, tags: Tag[]): string | undefined {
  const text = input.toLocaleLowerCase();
  let winner: { id: string; length: number } | undefined;
  for (const tag of tags) for (const raw of tag.triggerKeywords) {
    const keyword = raw.trim().toLocaleLowerCase();
    if (keyword && text.includes(keyword) && (!winner || keyword.length > winner.length)) winner = { id: tag.id, length: keyword.length };
  }
  return winner?.id;
}
function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}
function momentIsActive(moment: Moment, date: Date) {
  const day = date.getDay();
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (moment.allDay || moment.startTime === moment.endTime) return moment.days.includes(day);
  const start = timeToMinutes(moment.startTime);
  const end = timeToMinutes(moment.endTime);
  if (start < end) return moment.days.includes(day) && minutes >= start && minutes < end;
  const previousDay = (day + 6) % 7;
  return (moment.days.includes(day) && minutes >= start) ||
    (moment.days.includes(previousDay) && minutes < end);
}
export function momentNow(moments: Moment[] = DEFAULT_MOMENTS, date = new Date()): string {
  const ordered = [...moments].sort((a, b) => a.order - b.order);
  return ordered.find(moment => momentIsActive(moment, date))?.id || ordered[0]?.id || '';
}
export function expiryFor(
  keepFor: KeepFor,
  customShelfLife?: CustomShelfLife,
  now = new Date(),
): string | undefined {
  if (keepFor === 'forever') return undefined;
  if (keepFor === 'custom') {
    if (!customShelfLife) return undefined;
    if (customShelfLife.mode === 'date') {
      const [year, month, day] = customShelfLife.date.split('-').map(Number);
      return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
    }
    const amount = customShelfLife.amount * (customShelfLife.unit === 'hours' ? 60 * 60_000 : 24 * 60 * 60_000);
    return new Date(now.getTime() + amount).toISOString();
  }
  const durationDays: Record<Exclude<KeepFor, 'custom' | 'forever'>, number> = {
    '24h': 1, '3d': 3, '7d': 7, '30d': 30,
  };
  return new Date(now.getTime() + durationDays[keepFor] * 86400000).toISOString();
}
export function shelfLifeLabel(keepFor: KeepFor, customShelfLife?: CustomShelfLife): string {
  if (keepFor === '24h') return '24 hours';
  if (keepFor === '3d') return '3 days';
  if (keepFor === '7d') return '7 days';
  if (keepFor === '30d') return '30 days';
  if (keepFor === 'forever') return 'Forever';
  if (customShelfLife?.mode === 'duration') {
    return `${customShelfLife.amount} ${customShelfLife.unit === 'hours' ? 'hour' : 'day'}${customShelfLife.amount === 1 ? '' : 's'}`;
  }
  if (customShelfLife?.mode === 'date') {
    const [year, month, day] = customShelfLife.date.split('-').map(Number);
    return `Until ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(year, month - 1, day))}`;
  }
  return 'Custom';
}
export function archiveExpired(items: SavedItem[]): SavedItem[] {
  const now = Date.now();
  return items.map(item => !item.archivedAt && item.expiresAt && new Date(item.expiresAt).getTime() <= now
    ? { ...item, archivedAt: new Date().toISOString(), archivedReason: 'expired' } : item);
}
export function safeUrl(value: string): string | undefined {
  try { const url = new URL(value.trim()); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : undefined; }
  catch { return undefined; }
}
export function readableColor(hex: string) {
  const color = hex.replace('#', '');
  const r = parseInt(color.slice(0, 2), 16), g = parseInt(color.slice(2, 4), 16), b = parseInt(color.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#28231F' : '#FFF9F2';
}
export async function compressImage(file: File): Promise<string> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onerror = () => reject(new Error('Could not read that photo.'));
    reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('That image could not be opened.'));
    img.src = data;
  });
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d'); if (!context) throw new Error('Photo compression is unavailable in this browser.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.76);
}
