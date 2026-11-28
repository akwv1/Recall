export type KeepFor = '24h' | '7d' | 'forever';
export type Moment = 'Morning Briefing' | 'Out & Running Errands' | 'Free 15 Mins' | 'Weekend';
export type Theme = 'light' | 'dark';
export type SavedItem = {
  id: string; kind: 'note' | 'link' | 'photo'; title: string; text?: string;
  url?: string; thumbnailUrl?: string; photoDataUrl?: string; tagId?: string;
  keepFor: KeepFor; createdAt: string; expiresAt?: string; archivedAt?: string; archivedReason?: string;
};
export type Tag = { id: string; name: string; color: string; triggerKeywords: string[]; contextMoments: Moment[] };
export type Profile = { displayName: string; defaultKeepFor: KeepFor; theme: Theme };
export type Vault = { items: SavedItem[]; tags: Tag[]; profile: Profile };
export const MOMENTS: Moment[] = ['Morning Briefing', 'Out & Running Errands', 'Free 15 Mins', 'Weekend'];
export const STORAGE_KEY = 'recall-vault-v1';
export const COLORS = ['#DDAF9A', '#E9CC76', '#A7C4A0', '#9BBAC6', '#C0A6C8', '#E5A9A6', '#B8B6A5', '#D1B58F'];
export const starterTags: Tag[] = [
  { id: 'errand', name: 'Errand', color: '#DDAF9A', triggerKeywords: ['buy', 'pick up', 'return', 'grocery', 'pharmacy'], contextMoments: ['Out & Running Errands'] },
  { id: 'gift', name: 'Gift idea', color: '#E9CC76', triggerKeywords: ['flowers', 'gift', 'birthday', 'present'], contextMoments: ['Out & Running Errands', 'Weekend'] },
  { id: 'work', name: 'School or work', color: '#9BBAC6', triggerKeywords: ['work', 'school', 'meeting', 'project', 'class'], contextMoments: ['Morning Briefing', 'Free 15 Mins'] },
  { id: 'watch', name: 'Watch / Read', color: '#C0A6C8', triggerKeywords: ['youtube.com', 'video', 'article', 'read', 'watch', 'podcast'], contextMoments: ['Free 15 Mins', 'Weekend'] },
  { id: 'ask', name: 'Ask someone', color: '#A7C4A0', triggerKeywords: ['ask', 'tell', 'remind', 'call', 'text'], contextMoments: ['Morning Briefing', 'Out & Running Errands'] },
];
export const defaults: Vault = {
  items: [], tags: starterTags,
  profile: { displayName: 'My vault', defaultKeepFor: '7d', theme: 'light' },
};
const keepForValues: KeepFor[] = ['24h', '7d', 'forever'];
const momentValues = new Set<string>(MOMENTS);
type UnknownRecord = Record<string, unknown>;
function record(value: unknown): UnknownRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as UnknownRecord
    : undefined;
}
function validDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
export function parseBackup(value: unknown): Vault {
  const root = record(value);
  const data = record(root?.vault) || root;
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.tags)) {
    throw new Error('This file does not look like a Recall backup.');
  }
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
      !tag.contextMoments.every(moment => typeof moment === 'string' && momentValues.has(moment))
    ) {
      throw new Error(`The backup contains an invalid tag (${index + 1}).`);
    }
    return {
      id: tag.id,
      name: tag.name.trim(),
      color: tag.color,
      triggerKeywords: tag.triggerKeywords.map(keyword => (keyword as string).trim()).filter(Boolean),
      contextMoments: tag.contextMoments as Moment[],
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
      url,
      thumbnailUrl,
      photoDataUrl,
      tagId: typeof item.tagId === 'string' && tagIds.has(item.tagId) ? item.tagId : undefined,
      keepFor: item.keepFor as KeepFor,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt as string | undefined,
      archivedAt: item.archivedAt as string | undefined,
      archivedReason: item.archivedReason === 'expired' ? 'expired' : item.archivedAt ? 'done' : undefined,
    };
  });
  const profile = record(data.profile);
  if (!profile) throw new Error('The backup is missing its profile settings.');
  return {
    items,
    tags,
    profile: {
      displayName: typeof profile.displayName === 'string' ? profile.displayName.slice(0, 32) : defaults.profile.displayName,
      defaultKeepFor: keepForValues.includes(profile.defaultKeepFor as KeepFor) ? profile.defaultKeepFor as KeepFor : defaults.profile.defaultKeepFor,
      theme: profile.theme === 'dark' ? 'dark' : 'light',
    },
  };
}
export function readVault(): Vault {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaults, items: [], tags: starterTags.map(tag => ({ ...tag })) };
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
export function momentNow(date = new Date()): Moment {
  const hour = date.getHours();
  if (date.getDay() === 0 || date.getDay() === 6) return 'Weekend';
  if (hour >= 5 && hour < 11) return 'Morning Briefing';
  if (hour >= 19) return 'Free 15 Mins';
  return 'Out & Running Errands';
}
export function expiryFor(keepFor: KeepFor, now = new Date()): string | undefined {
  if (keepFor === 'forever') return undefined;
  return new Date(now.getTime() + (keepFor === '24h' ? 86400000 : 7 * 86400000)).toISOString();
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
