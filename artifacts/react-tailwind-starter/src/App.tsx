import { ClipboardBanner } from "./components/ClipboardBanner";
import {
  generateSyncCode,
  pushPersonalVault,
  pullPersonalVault,
  pushSharedTagItem,
  deleteSharedTagItem,
  pullSharedTagItems,
} from "@/lib/sync";
import { MemoryCollage } from "./components/MemoryCollage";
import { TutorialModal } from "./components/TutorialModal";
import { InstallBanner } from "./components/InstallBanner";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import {
  Archive, ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronDown, Clock3, ExternalLink,
  FileDown, FileUp, Filter, ImagePlus, Link2, Moon, Pencil, Plus, Search, Shuffle, Sun,
  Tag as TagIcon, Trash2, X, BookOpen, Inbox, Sparkles, RotateCcw, ChevronUp, Clock, HelpCircle, CheckSquare, Square, Cloud, Users, Copy,
} from 'lucide-react';
import {
  archiveExpired, autoTag, COLORS, compressImage, expiryFor, KeepFor, momentNow, parseBackup,
  Moment, CustomShelfLife, persistVault, Profile, readVault, readableColor, safeUrl, SavedItem, ChecklistItem, Tag, Theme, Vault, ACCENT_THEMES, WEEKDAYS, shelfLifeLabel,
} from '@/lib/recall';

type Screen = 'now' | 'saved' | 'profile' | 'tags' | 'moments';
type Mode = 'note' | 'link' | 'photo';
const keepOptions: { value: KeepFor; label: string }[] = [
  { value: '24h', label: '24 hours' }, { value: '3d', label: '3 days' }, { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' }, { value: 'forever', label: 'Forever' }, { value: 'custom', label: 'Custom' },
];
function id() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function dateLabel() { return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()); }
function localDateInputValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function RecallApp() {
  const [vault, setVault] = useState<Vault>(() => readVault());
  const [screen, setScreen] = useState<Screen>('now');
  const [moment, setMoment] = useState<string>(() => momentNow(readVault().moments));
  const [captureOpen, setCaptureOpen] = useState(false);
  const [clipboardLink, setClipboardLink] = useState<string | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(
  () => localStorage.getItem("recall_tutorial_seen") !== "1"
);
  const [editItem, setEditItem] = useState<SavedItem | null>(null);
  const [surprise, setSurprise] = useState<SavedItem | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [archivedView, setArchivedView] = useState(false);
  const [query, setQuery] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [tagDraft, setTagDraft] = useState<Tag | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ title: string; text: string; confirmLabel: string; run: () => void } | null>(null);
  const [importMessage, setImportMessage] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const [location, setLocation] = useLocation();

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2800); };
  const updateVault = (next: Vault, message?: string) => {
    if (!persistVault(next)) { notify('Your browser storage is full. Remove a photo or export a backup, then try again.'); return false; }
    setVault(next); if (message) notify(message); return true;
  };
  
  const skipNextPushRef = useRef(false);
  const lastSeenRemoteAtRef = useRef<string>("");
  const [syncing, setSyncing] = useState(false);

  const syncNow = async (silent = true, overrideCode?: string) => {
    setSyncing(true);
    try {
      let nextVault = overrideCode
        ? { ...vault, profile: { ...vault.profile, syncCode: overrideCode } }
        : vault;
      let changed = Boolean(overrideCode);

      if (nextVault.profile.syncCode) {
        const pullRes = await pullPersonalVault(nextVault.profile.syncCode);
        if (pullRes.error) {
          if (!silent) notify(pullRes.error);
          return;
        }
        const remote = pullRes.vault;
        const remoteAt = pullRes.updatedAt || "";

        if (
          remote &&
          Array.isArray(remote.items) &&
          remoteAt &&
          (overrideCode || remoteAt !== lastSeenRemoteAtRef.current)
        ) {
          lastSeenRemoteAtRef.current = remoteAt;
          const localPhotos = new Map(
            nextVault.items.filter((i) => i.photoDataUrl).map((i) => [i.id, i.photoDataUrl!])
          );
          const mergedItems = remote.items.map((rItem) =>
            localPhotos.has(rItem.id) && !rItem.photoDataUrl
              ? { ...rItem, photoDataUrl: localPhotos.get(rItem.id) }
              : rItem
          );

          nextVault = {
            ...remote,
            profile: {
              ...remote.profile,
              avatar: remote.profile.avatar || nextVault.profile.avatar,
              syncCode: nextVault.profile.syncCode,
            },
            items: mergedItems,
          };
          changed = true;
        } else if (!remote && nextVault.profile.syncCode) {
          // Brand-new sync code with no cloud row yet—seed it once
          const pushRes = await pushPersonalVault(nextVault.profile.syncCode, nextVault);
          if (pushRes.updatedAt) lastSeenRemoteAtRef.current = pushRes.updatedAt;
        }
      }

      const sharedTags = nextVault.tags.filter((t) => Boolean(t.shareCode));
      if (sharedTags.length > 0) {
        const localMap = new Map(nextVault.items.map((i) => [i.id, i]));
        for (const tag of sharedTags) {
          const sharedItems = await pullSharedTagItems(tag.shareCode!);
          for (const sItem of sharedItems) {
            const mappedItem: SavedItem = { ...sItem, tagId: tag.id };
            const existing = localMap.get(mappedItem.id);
            if (!existing || JSON.stringify(existing) !== JSON.stringify(mappedItem)) {
              localMap.set(mappedItem.id, mappedItem);
              changed = true;
            }
          }
        }
        if (changed) {
          nextVault = { ...nextVault, items: Array.from(localMap.values()) };
        }
      }

      if (changed) {
        skipNextPushRef.current = true;
        setVault(nextVault);
        persistVault(nextVault);
      }

      if (!silent) notify("Synced with cloud!");
    } finally {
      setSyncing(false);
    }
  };

  const syncNowRef = useRef(syncNow);
  syncNowRef.current = syncNow;

  // Poll every 4 seconds while active (pull-only so it never overwrites remote edits!)
  useEffect(() => {
    void syncNowRef.current(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void syncNowRef.current(true);
    }, 4000);
    const onFocus = () => void syncNowRef.current(true);
    const onVis = () => {
      if (document.visibilityState === "visible") void syncNowRef.current(true);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [vault.profile.syncCode, vault.tags.map((t) => t.shareCode).join(",")]);

  // Push immediately whenever local vault is modified by the user
  useEffect(() => {
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    if (vault.profile.syncCode) {
      void pushPersonalVault(vault.profile.syncCode, vault).then((res) => {
        if (res.updatedAt) lastSeenRemoteAtRef.current = res.updatedAt;
      });
    }
    for (const tag of vault.tags) {
      if (!tag.shareCode) continue;
      const itemsInTag = vault.items.filter((i) => i.tagId === tag.id && !i.archivedAt);
      for (const item of itemsInTag) {
        void pushSharedTagItem(tag.shareCode, item);
      }
    }
  }, [vault]);

  useEffect(() => {
    const cleaned = archiveExpired(vault.items);
    if (cleaned.some((item, index) => item !== vault.items[index])) updateVault({ ...vault, items: cleaned });
    // The initial scan runs once; expiration is also checked on a regular cadence below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setVault(previous => {
      const cleaned = archiveExpired(previous.items);
      if (cleaned.every((item, i) => item === previous.items[i])) return previous;
      const next = { ...previous, items: cleaned }; persistVault(next); return next;
    }), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const refreshMoment = () => { if (document.visibilityState === 'visible') setMoment(momentNow(vault.moments)); };
    document.addEventListener('visibilitychange', refreshMoment);
    return () => document.removeEventListener('visibilitychange', refreshMoment);
  }, [vault.moments]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', vault.profile.theme === 'dark');
    root.dataset.theme = vault.profile.accentTheme || 'warm-paper';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    const palette = ACCENT_THEMES.find(theme => theme.id === vault.profile.accentTheme) || ACCENT_THEMES[0];
    themeMeta?.setAttribute('content', vault.profile.theme === 'dark' ? palette.dark : palette.light);
  }, [vault.profile.theme, vault.profile.accentTheme]);
  useEffect(() => {
    if (!location || location === '/') return;
    setLocation('/');
  }, [location, setLocation]);

  const activeItems = useMemo(() => vault.items.filter(item => !item.archivedAt), [vault.items]);
  const archivedItems = useMemo(() => vault.items.filter(item => !!item.archivedAt), [vault.items]);
  const currentMoment = vault.moments.find(entry => entry.id === moment);
  const nowItems = activeItems.filter(item => {
    const tag = vault.tags.find(entry => entry.id === item.tagId);
    return Boolean(tag?.contextMoments.includes(moment));
  });
  const filteredItems = (archivedView ? archivedItems : activeItems).filter(item => {
    const search = `${item.title} ${item.text || ''} ${item.url || ''}`.toLowerCase();
    return (!query || search.includes(query.toLowerCase())) && (!filterTag || item.tagId === filterTag);
  });

  function addItem(item: Omit<SavedItem, 'id' | 'createdAt'>) {
    const nextItem: SavedItem = { ...item, id: id(), createdAt: new Date().toISOString() };
    if (updateVault({ ...vault, items: [nextItem, ...vault.items] }, 'Saved to your vault.')) setCaptureOpen(false);
  }
  async function openCaptureWithClipboardCheck() {
    setClipboardLink(null);
    setCaptureOpen(true);
    try {
      if (navigator.clipboard?.readText) {
        const raw = (await navigator.clipboard.readText()).trim();
        const valid = safeUrl(raw);
        if (valid && !existingUrls.has(valid)) {
          setCaptureOpen(false);
          void quickSaveUrl(valid);
        }
      }
    } catch {
      // User didn't tap Paste or clipboard has no link—empty capture modal stays open
    }
  }
  function archiveItem(item: SavedItem, reason = 'done') {
    updateVault({ ...vault, items: vault.items.map(current => current.id === item.id
      ? { ...current, archivedAt: new Date().toISOString(), archivedReason: reason } : current) }, reason === 'done' ? 'Tucked away. Nice work.' : 'Moved to archive.');
    const tag = vault.tags.find(t => t.id === item.tagId);
    if (tag?.shareCode) void deleteSharedTagItem(tag.shareCode, item.id);
  }
  function restoreItem(item: SavedItem) {
    updateVault({ ...vault, items: vault.items.map(current => current.id === item.id
      ? { ...current, archivedAt: undefined, archivedReason: undefined, expiresAt: expiryFor(current.keepFor, current.customShelfLife) } : current) }, 'Back in your active vault.');
  }
  function deleteItem(itemId: string) {
    updateVault({ ...vault, items: vault.items.filter(item => item.id !== itemId) }, 'Permanently deleted.');
    setPendingDelete(null);
    const target = vault.items.find(i => i.id === itemId);
    const tag = vault.tags.find(t => t.id === target?.tagId);
    if (tag?.shareCode) void deleteSharedTagItem(tag.shareCode, itemId);
  }
  function saveEdit(item: SavedItem) {
    updateVault({ ...vault, items: vault.items.map(current => current.id === item.id ? item : current) }, 'Changes saved.');
    setEditItem(null);
  }
  
  function toggleChecklistRow(itemId: string, rowId: string) {
    updateVault({
      ...vault,
      items: vault.items.map((current) =>
        current.id === itemId && current.checklist
          ? {
              ...current,
              checklist: current.checklist.map((row) =>
                row.id === rowId ? { ...row, done: !row.done } : row
              ),
            }
          : current
      ),
    });
  }
  function updateProfile(patch: Partial<Profile>) {
    updateVault({ ...vault, profile: { ...vault.profile, ...patch } });
  }
  function exportBackup() {
    const blob = new Blob([JSON.stringify({ version: 1, vault }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `recall-backup-${new Date().toISOString().slice(0, 10)}.json`; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importBackup(file?: File) {
    if (!file) return;
    setConfirmAction({
      title: 'Replace this vault?',
      text: 'Importing a backup replaces the memories, tags, moments, and settings currently saved on this device. Export a copy first if you want to keep them.',
      confirmLabel: 'Import backup',
      run: async () => {
        try {
          const next = parseBackup(JSON.parse(await file.text()) as unknown);
          if (updateVault(next)) { setImportMessage('Backup restored successfully.'); setVault(next); setMoment(momentNow(next.moments)); }
        } catch (error) { setImportMessage(error instanceof Error ? error.message : 'Could not read this backup.'); }
        if (importRef.current) importRef.current.value = '';
      },
    });
  }
  function clearArchived() {
    if (!archivedItems.length) { notify('Your archive is already clear.'); return; }
    setConfirmAction({ title: 'Clear the archive?', text: `Permanently delete ${archivedItems.length} archived ${archivedItems.length === 1 ? 'memory' : 'memories'} from this device?`, confirmLabel: 'Clear archive', run: () => updateVault({ ...vault, items: activeItems }, 'Archived memories cleared.') });
  }
  function saveTag(tag: Tag) {
    const exists = vault.tags.some(current => current.id === tag.id);
    const tags = exists ? vault.tags.map(current => current.id === tag.id ? tag : current) : [...vault.tags, tag];
    if (updateVault({ ...vault, tags }, exists ? 'Tag updated.' : 'Tag created.')) setTagDraft(null);
  }
  function removeTag(tagId: string) {
    setConfirmAction({ title: 'Delete this tag?', text: 'Saved memories will stay in your vault without a tag.', confirmLabel: 'Delete tag', run: () => {
      updateVault({ ...vault, tags: vault.tags.filter(tag => tag.id !== tagId), items: vault.items.map(item => item.tagId === tagId ? { ...item, tagId: undefined } : item) }, 'Tag removed.');
      if (filterTag === tagId) setFilterTag('');
    } });
  }  
  
  const existingUrls = useMemo(
    () => new Set(activeItems.map((item) => item.url).filter((u): u is string => Boolean(u))),
    [activeItems]
  );

  async function quickSaveUrl(rawUrl: string) {
    const url = safeUrl(rawUrl);
    if (!url) return;
    const preview = await fetchLinkPreview(url);
    const title = preview.title?.trim() || url;
    const thumbnailUrl = preview.thumbnailUrl;

    const tagId = autoTag(`${title} ${url}`, vault.tags);
    const keepFor = vault.profile.defaultKeepFor;
    addItem({
      kind: "link",
      title,
      url,
      thumbnailUrl,
      tagId,
      keepFor,
      customShelfLife: keepFor === "custom" ? vault.profile.defaultCustomShelfLife : undefined,
      expiresAt: expiryFor(keepFor, vault.profile.defaultCustomShelfLife),
    });
  }
  function surpriseMe() {
    if (!activeItems.length) { notify('Save a memory first and it can surprise you later.'); return; }
    setSurprise(activeItems[Math.floor(Math.random() * activeItems.length)]);
  }

  return (
    <main className="app-shell min-h-[100dvh] pb-28">
      <div className="mx-auto min-h-[100dvh] w-full max-w-md px-5">
        <header className="flex items-center justify-between pb-7 pt-6">
          <button type="button" onClick={() => setScreen('now')} className="flex items-center gap-2.5 text-left" aria-label="Recall home" data-testid="button-home">
            <img
              src="/apple-touch-icon.png"
              alt="Recall"
              className="h-9 w-9 rounded-[13px] border border-border object-cover shadow-xs"
            />
            <span className="font-serif text-[22px] font-semibold tracking-[-.04em]">Recall</span>
          </button>
            <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              aria-label="How Recall works"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground transition"
            >
              <HelpCircle size={17} />
            </button>
            <button type="button" onClick={() => setScreen('profile')} aria-label="Open profile" data-testid="button-profile"
              className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary font-serif text-sm font-semibold hover:border-primary/40 ${screen === 'profile' ? 'ring-2 ring-primary/30' : ''}`}>
              {vault.profile.avatar ? (
                <img src={vault.profile.avatar} alt={vault.profile.displayName} className="h-full w-full object-cover" />
              ) : (
                (vault.profile.displayName.trim().charAt(0) || 'R').toUpperCase()
              )}
            </button>
          </div>
        </header>
        {screen === 'now' && <section className="animate-appear">
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">{dateLabel()}</p>
          <div className="mt-1 flex items-end justify-between">
            <div><h1 className="font-serif text-[38px] leading-tight tracking-[-.055em]">Right now</h1>
              <p className="mt-1 text-sm text-muted-foreground">A little help for this moment.</p></div>
            <button type="button" onClick={surpriseMe} className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-2 text-[11px] font-semibold hover:border-primary/40" data-testid="button-surprise">
              <Shuffle size={13} /> Surprise me
            </button>
          </div>
          {vault.profile.collageEnabled !== false && (
            <MemoryCollage
              items={activeItems}
              tags={vault.tags}
              onSelect={(item) => setEditItem(item)}
            />
          )}
          <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Choose a context moment">
            {[...vault.moments].sort((a, b) => a.order - b.order).map(entry => <button key={entry.id} type="button" role="tab" aria-selected={moment === entry.id} onClick={() => setMoment(entry.id)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-[11px] font-medium transition-colors ${moment === entry.id ? 'bg-foreground text-background' : 'border border-border bg-card text-muted-foreground hover:text-foreground'}`}
              data-testid={`moment-${entry.id}`}>{entry.name}</button>)}
          </div>
          <div className="mb-4 mt-5 flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">{nowItems.length} {nowItems.length === 1 ? 'memory' : 'memories'} for {currentMoment?.name || 'this moment'}</p>
            <button type="button" onClick={() => { setScreen('saved'); setArchivedView(false); }} className="text-xs font-semibold text-primary hover:underline" data-testid="link-all-saved">Browse all</button>
          </div>
          {nowItems.length ? <div className="space-y-3">{nowItems.map(item => <MemoryCard key={item.id} item={item} tags={vault.tags}
            onDone={() => archiveItem(item)} onEdit={() => setEditItem(item)} onPreview={setPreview} onToggleChecklist={(rowId) => toggleChecklistRow(item.id, rowId)} />)}</div> : <EmptyState icon={<Inbox size={21} />} title="Nothing asking for you here." text="Save a note, link, or photo. It will find its way back when the moment fits." action={() => setCaptureOpen(true)} />}
        </section>}
        {screen === 'saved' && <section className="animate-appear">
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">Your personal vault</p>
          <h1 className="mt-1 font-serif text-[38px] leading-tight tracking-[-.055em]">All saved</h1>
          <div className="mt-5 grid grid-cols-2 rounded-full border border-border bg-secondary p-1">
            {[false, true].map(archived => <button key={String(archived)} type="button" onClick={() => setArchivedView(archived)}
              className={`rounded-full py-2 text-xs font-semibold transition-colors ${archivedView === archived ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
              data-testid={`tab-${archived ? 'archived' : 'active'}`}>{archived ? `Archived ${archivedItems.length || ''}` : `Active ${activeItems.length || ''}`}</button>)}
          </div>
          <label className="mt-4 flex h-11 items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 text-muted-foreground">
            <Search size={16} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search your memories" className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" aria-label="Search saved memories" data-testid="input-search" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" data-testid="button-clear-search"><X size={15} /></button>}
          </label>
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-2">
            <button type="button" onClick={() => setFilterTag('')} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${!filterTag ? 'bg-foreground text-background' : 'border border-border bg-card text-muted-foreground'}`} data-testid="filter-tag-all"><Filter size={12} className="mr-1 inline" />All tags</button>
            {vault.tags.map(tag => <button key={tag.id} type="button" onClick={() => setFilterTag(filterTag === tag.id ? '' : tag.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${filterTag === tag.id ? 'ring-2 ring-primary/50' : ''}`} style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`filter-tag-${tag.id}`}>{tag.name}</button>)}
          </div>
          <div className="mt-3">
            {filteredItems.length ? <div className="space-y-3">{filteredItems.map(item => <MemoryCard key={item.id} item={item} tags={vault.tags} archived={archivedView}
              onDone={() => archiveItem(item)} onEdit={() => setEditItem(item)} onPreview={setPreview} onRestore={() => restoreItem(item)} onDelete={() => setPendingDelete(item.id)}
              onToggleChecklist={(rowId) => toggleChecklistRow(item.id, rowId)} />)}</div>
              : <EmptyState icon={archivedView ? <Archive size={21} /> : <BookOpen size={21} />} title={archivedView ? 'Your archive is quiet.' : query || filterTag ? 'No matches found.' : 'Your shelf is waiting.'}
                text={archivedView ? 'Finished and expired memories rest here. Restore any you want back.' : 'Keep the useful things. Recall will bring them back at the right time.'} action={archivedView ? undefined : () => setCaptureOpen(true)} />}
          </div>
        </section>}
        {screen === 'profile' && <section className="animate-appear">
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">All yours, all local</p>
          <h1 className="mt-1 font-serif text-[38px] leading-tight tracking-[-.055em]">Your profile</h1>
                     <div className="flex items-center gap-3.5">
              <label className="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-border bg-secondary font-serif text-lg font-semibold">
                {vault.profile.avatar ? (
                  <img src={vault.profile.avatar} alt={vault.profile.displayName} className="h-full w-full object-cover" />
                ) : (
                  (vault.profile.displayName.trim().charAt(0) || 'R').toUpperCase()
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[10px] font-sans font-semibold text-white opacity-0 transition group-hover:opacity-100">
                  Edit
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const dataUrl = await compressImage(file);
                    updateProfile({ avatar: dataUrl });
                    notify('Profile photo updated.');
                  }}
                />
              </label>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Display name</span>
                <input
                  value={vault.profile.displayName}
                  maxLength={32}
                  onChange={event => updateProfile({ displayName: event.target.value })}
                  className="mt-0.5 block w-full border-b border-border bg-transparent py-1 text-sm font-semibold outline-none focus:border-primary"
                  data-testid="input-display-name"
                />
                <div className="mt-1.5 flex items-center gap-3 text-[11px]">
                  <label className="cursor-pointer font-medium text-primary hover:underline">
                    Upload photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await compressImage(file);
                        updateProfile({ avatar: dataUrl });
                        notify('Profile photo updated.');
                      }}
                    />
                  </label>
                  {vault.profile.avatar && (
                    <button
                      type="button"
                      onClick={() => {
                        updateProfile({ avatar: undefined });
                        notify('Profile photo removed.');
                      }}
                      className="font-medium text-muted-foreground hover:text-foreground"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <StatCard label="Total saved" value={vault.items.length} icon={<BookOpen size={16} />} />
            <StatCard label="Cleared this week" value={vault.items.filter(item => item.archivedAt && Date.now() - new Date(item.archivedAt).getTime() < 7 * 86400000).length} icon={<Check size={16} />} />
          </div>
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div>
                <p className="text-sm font-semibold">Memory Board widget</p>
                <p className="text-xs text-muted-foreground">Show a shuffled collage with captions on your home screen.</p>
              </div>
              <button
                type="button"
                onClick={() => updateProfile({ collageEnabled: vault.profile.collageEnabled === false })}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  vault.profile.collageEnabled !== false
                    ? 'bg-foreground text-background'
                    : 'border border-border bg-secondary text-muted-foreground'
                }`}
              >
                {vault.profile.collageEnabled !== false ? 'On' : 'Off'}
              </button>
            </div>
                        <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cloud size={16} className="text-primary" />
                  <h2 className="text-sm font-semibold">Personal cloud sync</h2>
                </div>
                {vault.profile.syncCode && (
                  <button
                    type="button"
                    onClick={() => void syncNow(false)}
                    disabled={syncing}
                    className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[10px] font-semibold hover:border-primary/40 disabled:opacity-50"
                  >
                    {syncing ? "Syncing…" : "Sync now"}
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Use a private Sync Code to sync your own devices and Apple Shortcuts automatically.
              </p>
              {vault.profile.syncCode ? (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/60 px-3 py-2">
                  <span className="font-mono text-xs font-bold tracking-wider">{vault.profile.syncCode}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(vault.profile.syncCode!);
                        notify("Sync code copied.");
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[10px] font-semibold border border-border"
                    >
                      <Copy size={11} /> Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => updateProfile({ syncCode: undefined })}
                      className="rounded-full px-2 py-1 text-[10px] font-semibold text-muted-foreground hover:text-destructive"
                    >
                      Unlink
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const code = generateSyncCode("RCL");
                      updateProfile({ syncCode: code });
                      notify(`Sync code ${code} created.`);
                    }}
                    className="rounded-full bg-foreground px-3.5 py-1.5 text-xs font-semibold text-background hover:opacity-90"
                  >
                    Generate code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const entered = window.prompt("Enter your existing Sync Code (e.g. RCL-4A9K):");
                      if (entered && entered.trim()) {
                        updateProfile({ syncCode: entered.trim().toUpperCase() });
                        notify("Sync code linked!");
                      }
                    }}
                    className="rounded-full border border-border bg-secondary px-3.5 py-1.5 text-xs font-semibold hover:border-primary/40"
                  >
                    Enter existing code
                  </button>
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2"><Clock3 size={16} className="text-primary" /><h2 className="text-sm font-semibold">Default shelf life</h2></div>
              <p className="mt-1 text-xs text-muted-foreground">New memories stay active for…</p>
              <KeepSelector value={vault.profile.defaultKeepFor} customValue={vault.profile.defaultCustomShelfLife} onChange={(value, custom) => updateProfile({ defaultKeepFor: value, defaultCustomShelfLife: custom })} testPrefix="profile-keep" />
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">{vault.profile.theme === 'dark' ? <Moon size={16} className="text-primary" /> : <Sun size={16} className="text-primary" />}<div><h2 className="text-sm font-semibold">Appearance</h2><p className="text-xs text-muted-foreground">Choose the light that feels right.</p></div></div>
                <div className="flex rounded-full border border-border bg-secondary p-1">
                  {(['light', 'dark'] as Theme[]).map(theme => <button key={theme} type="button" onClick={() => updateProfile({ theme })} aria-pressed={vault.profile.theme === theme} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold capitalize ${vault.profile.theme === theme ? 'bg-card shadow-sm' : 'text-muted-foreground'}`} data-testid={`button-theme-${theme}`}>{theme}</button>)}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {ACCENT_THEMES.map(theme => <button key={theme.id} type="button" onClick={() => updateProfile({ accentTheme: theme.id })} aria-pressed={vault.profile.accentTheme === theme.id} className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold ${vault.profile.accentTheme === theme.id ? 'border-primary bg-accent/40' : 'border-border bg-secondary'}`} data-testid={`button-accent-${theme.id}`}>
                  <span className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ background: theme.light, boxShadow: `inset 0 -8px 0 ${theme.dark}` }} /><span>{theme.label}</span>{vault.profile.accentTheme === theme.id && <Check size={14} className="ml-auto text-primary" />}
                </button>)}
              </div>
            </div>
            <button type="button" onClick={() => setScreen('moments')} className="flex w-full items-center justify-between rounded-2xl border border-border bg-card p-4 text-left hover:border-primary/40" data-testid="button-manage-moments">
              <span className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary"><Clock size={17} /></span><span><strong className="block text-sm">Manage moments</strong><small className="text-xs text-muted-foreground">{vault.moments.length} context moments · days and hours</small></span></span><ChevronDown className="-rotate-90 text-muted-foreground" size={17} />
            </button>
            <button type="button" onClick={() => setScreen('tags')} className="flex w-full items-center justify-between rounded-2xl border border-border bg-card p-4 text-left hover:border-primary/40" data-testid="button-manage-tags">
              <span className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary"><TagIcon size={17} /></span><span><strong className="block text-sm">Manage tags</strong><small className="text-xs text-muted-foreground">{vault.tags.length} tags · moments and trigger words</small></span></span><ChevronDown className="-rotate-90 text-muted-foreground" size={17} />
            </button>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2"><FileDown size={16} className="text-primary" /><h2 className="text-sm font-semibold">Your backup</h2></div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Everything stays on this device. Keep a copy somewhere safe.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={exportBackup} className="flex items-center justify-center gap-2 rounded-xl bg-foreground px-3 py-2.5 text-xs font-semibold text-background hover:opacity-90" data-testid="button-export"><FileDown size={14} />Export JSON</button>
                <button type="button" onClick={() => importRef.current?.click()} className="flex items-center justify-center gap-2 rounded-xl border border-border bg-secondary px-3 py-2.5 text-xs font-semibold hover:border-primary/40" data-testid="button-import"><FileUp size={14} />Import backup</button>
              </div>
              <input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={event => importBackup(event.target.files?.[0])} data-testid="input-import" />
              {importMessage && <p role="status" className="mt-2 text-xs text-primary" data-testid="status-import">{importMessage}</p>}
            </div>
            <button type="button" onClick={clearArchived} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left hover:border-destructive/40" data-testid="button-clear-archived">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-destructive"><Trash2 size={16} /></span><span><strong className="block text-sm">Clear all archived</strong><small className="text-xs text-muted-foreground">Permanently remove {archivedItems.length} memories</small></span>
            </button>
            <p className="px-2 text-center text-[11px] leading-5 text-muted-foreground">Recall is a private little corner. No account, no sync, no one else in here.</p>
          </div>
        </section>}
        {screen === 'tags' && <section className="animate-appear">
          <button type="button" onClick={() => setScreen('profile')} className="mb-4 inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground" data-testid="button-back-profile"><ArrowLeft size={15} /> Profile</button>
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">Sort the sparks</p>
          <div className="mt-1 flex items-end justify-between"><div><h1 className="font-serif text-[38px] leading-tight tracking-[-.055em]">Your tags</h1><p className="mt-1 text-sm text-muted-foreground">Tags guide memories back to you.</p></div>
            <button type="button" onClick={() => setTagDraft({ id: id(), name: '', color: COLORS[0], triggerKeywords: [], contextMoments: [] })} className="flex h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-semibold text-background hover:opacity-90" data-testid="button-add-tag"><Plus size={15} /> New tag</button>
          </div>
          <div className="mt-5 space-y-2.5">
            {vault.tags.map(tag => <article key={tag.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-3.5" data-testid={`tag-card-${tag.id}`}>
              <div className="flex min-w-0 items-center gap-3"><span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
                <span className="min-w-0"><strong className="block truncate text-sm">{tag.name}</strong><small className="block truncate text-[11px] text-muted-foreground">{tag.triggerKeywords.length ? tag.triggerKeywords.join(', ') : 'No trigger words'}</small></span></div>
              <div className="ml-2 flex shrink-0 items-center gap-1"><button type="button" onClick={() => setTagDraft({ ...tag })} aria-label={`Edit ${tag.name}`} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-secondary" data-testid={`button-edit-tag-${tag.id}`}><Pencil size={15} /></button>
                <button type="button" onClick={() => removeTag(tag.id)} aria-label={`Delete ${tag.name}`} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive" data-testid={`button-delete-tag-${tag.id}`}><Trash2 size={15} /></button></div>
            </article>)}
          </div>
        </section>}
        {screen === 'moments' && <MomentsManager moments={vault.moments} onBack={() => setScreen('profile')} onSave={moments => {
          updateVault({ ...vault, moments, tags: vault.tags.map(tag => ({ ...tag, contextMoments: tag.contextMoments.filter(momentId => moments.some(entry => entry.id === momentId)) })) });
          if (!moments.some(entry => entry.id === moment)) setMoment(momentNow(moments));
        }} onDelete={(entry) => setConfirmAction({ title: `Delete “${entry.name}”?`, text: 'Its tag connections will be removed. Saved memories remain safely in your vault.', confirmLabel: 'Delete moment', run: () => {
          const moments = vault.moments.filter(current => current.id !== entry.id).map((current, index) => ({ ...current, order: index }));
          updateVault({ ...vault, moments, tags: vault.tags.map(tag => ({ ...tag, contextMoments: tag.contextMoments.filter(momentId => momentId !== entry.id) })) });
          if (moment === entry.id) setMoment(momentNow(moments));
        } })} />}
        <nav aria-label="Main navigation" className="safe-bottom fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md items-center justify-around border-t border-border/80 bg-background/95 px-5 pt-2.5 backdrop-blur-md">
          <button type="button" onClick={() => setScreen('now')} aria-current={screen === 'now' ? 'page' : undefined} className={`flex min-w-[76px] flex-col items-center gap-1 py-1 text-[10px] font-semibold ${screen === 'now' ? 'text-primary' : 'text-muted-foreground'}`} data-testid="nav-right-now"><Sparkles size={18} strokeWidth={1.8} /><span>Right now</span></button>
          <button type="button" onClick={() => void openCaptureWithClipboardCheck()} aria-label="Capture a memory" className="-mt-7 flex h-[58px] w-[58px] items-center justify-center rounded-full border-[5px] border-background bg-primary text-primary-foreground shadow-md transition-transform hover:-translate-y-1 active:scale-95" data-testid="button-capture"><Plus size={23} strokeWidth={2.2} /></button>
          <button type="button" onClick={() => setScreen('saved')} aria-current={screen === 'saved' ? 'page' : undefined} className={`flex min-w-[76px] flex-col items-center gap-1 py-1 text-[10px] font-semibold ${screen === 'saved' ? 'text-primary' : 'text-muted-foreground'}`} data-testid="nav-all-saved"><Archive size={18} strokeWidth={1.8} /><span>All saved</span></button>
        </nav>
      </div>
      {captureOpen && (
        <CaptureModal
          tags={vault.tags}
          defaultKeepFor={vault.profile.defaultKeepFor}
          defaultCustomShelfLife={vault.profile.defaultCustomShelfLife}
          clipboardLink={clipboardLink}
          onClearClipboardLink={() => setClipboardLink(null)}
          onQuickSaveUrl={(link) => {
            setCaptureOpen(false);
            setClipboardLink(null);
            void quickSaveUrl(link);
          }}
          onClose={() => {
            setCaptureOpen(false);
            setClipboardLink(null);
          }}
          onSave={addItem}
          notify={notify}
        />
      )}
      {editItem && <EditModal item={editItem} tags={vault.tags} onClose={() => setEditItem(null)} onSave={saveEdit} />}
      {tagDraft && <TagEditor tag={tagDraft} moments={vault.moments} customColors={vault.profile.customColors ?? COLORS} onSaveCustomColors={(customColors) => updateProfile({ customColors })} onClose={() => setTagDraft(null)} onSave={saveTag} />}
      {surprise && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-5" role="dialog" aria-modal="true" aria-label="Surprise memory">
        <div className="w-full max-w-sm rounded-[26px] border border-border bg-card p-5 shadow-xl animate-appear"><div className="mb-4 flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Shuffle size={14} /> A little nudge</span><CloseButton onClick={() => setSurprise(null)} /></div>
          <MemoryCard item={surprise} tags={vault.tags} onDone={() => { archiveItem(surprise); setSurprise(null); }} onEdit={() => { setEditItem(surprise); setSurprise(null); }} onPreview={setPreview} />
          <button type="button" onClick={surpriseMe} className="mt-3 w-full rounded-full border border-border py-2.5 text-xs font-semibold hover:bg-secondary" data-testid="button-surprise-again">Another nudge</button>
        </div></div>}
      {preview && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3" role="dialog" aria-modal="true" aria-label="Photo preview" onClick={() => setPreview(null)}>
        <button type="button" onClick={() => setPreview(null)} aria-label="Close photo preview" className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white" data-testid="button-close-preview"><X size={20} /></button><img src={preview} alt="Saved photo expanded" className="max-h-[90vh] max-w-full rounded-xl object-contain" onClick={event => event.stopPropagation()} data-testid="img-photo-fullscreen" /></div>}
      {pendingDelete && <ConfirmDialog title="Delete this memory?" text="It will be removed from this device for good." onCancel={() => setPendingDelete(null)} onConfirm={() => deleteItem(pendingDelete)} />}
      {confirmAction && <ConfirmDialog title={confirmAction.title} text={confirmAction.text} confirmLabel={confirmAction.confirmLabel} onCancel={() => { setConfirmAction(null); if (importRef.current) importRef.current.value = ''; }} onConfirm={() => { const action = confirmAction.run; setConfirmAction(null); void action(); }} />}
      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-foreground px-4 py-2.5 text-xs font-medium text-background shadow-lg" data-testid="status-toast">{toast}</div>}
      <TutorialModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />
   </main>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <div className="rounded-2xl border border-border bg-card p-4"><div className="flex items-center justify-between text-muted-foreground"><span className="text-[11px] font-medium">{label}</span>{icon}</div><strong className="mt-2 block font-serif text-[29px] leading-none">{value}</strong></div>;
}
function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: () => void }) {
  return <div className="mt-6 rounded-[24px] border border-dashed border-border bg-card/70 px-6 py-9 text-center" data-testid="empty-state">
    <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">{icon}</span>
    <h2 className="mt-4 font-serif text-xl font-semibold">{title}</h2><p className="mx-auto mt-2 max-w-[250px] text-xs leading-5 text-muted-foreground">{text}</p>
    {action && <button type="button" onClick={action} className="mt-4 rounded-full bg-foreground px-4 py-2.5 text-xs font-semibold text-background" data-testid="button-empty-capture">Save something</button>}
  </div>;
}
function KeepSelector({ value, customValue, onChange, testPrefix }: { value: KeepFor; customValue?: CustomShelfLife; onChange: (value: KeepFor, custom?: CustomShelfLife) => void; testPrefix: string }) {
  const custom = customValue || { mode: 'duration' as const, amount: 3, unit: 'days' as const };
  return <div className="mt-3">
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
    {keepOptions.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value, option.value === 'custom' ? custom : undefined)}
      className={`rounded-full border px-2 py-2 text-[11px] font-semibold transition-colors ${value === option.value ? 'border-foreground bg-foreground text-background' : 'border-border bg-secondary text-muted-foreground hover:text-foreground'}`}
      data-testid={`${testPrefix}-${option.value}`}>{option.label}</button>)}
    </div>
    {value === 'custom' && <div className="mt-3 rounded-xl bg-secondary/70 p-3">
      <div className="mb-2 grid grid-cols-2 gap-2">
        {(['duration', 'date'] as const).map(mode => <button key={mode} type="button" aria-pressed={custom.mode === mode} onClick={() => { const future = new Date(); future.setDate(future.getDate() + 3); onChange('custom', mode === 'date' ? { mode, date: custom.mode === 'date' ? custom.date : localDateInputValue(future) } : custom.mode === 'duration' ? custom : { mode, amount: 3, unit: 'days' }); }} className={`rounded-lg py-2 text-[11px] font-semibold capitalize ${custom.mode === mode ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`} data-testid={`${testPrefix}-custom-${mode}`}>{mode === 'date' ? 'Exact date' : 'Duration'}</button>)}
      </div>
      {custom.mode === 'duration' ? <div className="flex gap-2">
         <label className="min-w-0 flex-1"><span className="sr-only">Custom amount</span><input type="number" min="1" max="87600" value={custom.amount} onChange={event => onChange('custom', { ...custom, amount: Math.min(87600, Math.max(1, Number(event.target.value) || 1)) })} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm" data-testid={`${testPrefix}-custom-amount`} /></label>
        <select aria-label="Custom duration unit" value={custom.unit} onChange={event => onChange('custom', { ...custom, unit: event.target.value as 'hours' | 'days' })} className="rounded-lg border border-border bg-card px-3 text-sm" data-testid={`${testPrefix}-custom-unit`}><option value="hours">Hours</option><option value="days">Days</option></select>
       </div> : <label className="block"><span className="sr-only">Expiry date</span><input type="date" min={localDateInputValue()} value={custom.date} onChange={event => { if (event.target.value) onChange('custom', { ...custom, date: event.target.value }); }} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm" data-testid={`${testPrefix}-custom-date`} /></label>}
    </div>}
  </div>;
}
function MomentsManager({ moments, onBack, onSave, onDelete }: { moments: Moment[]; onBack: () => void; onSave: (moments: Moment[]) => void; onDelete: (moment: Moment) => void }) {
  const [newName, setNewName] = useState('');
  const ordered = [...moments].sort((a, b) => a.order - b.order);
  function update(idValue: string, patch: Partial<Moment>) { onSave(ordered.map(entry => entry.id === idValue ? { ...entry, ...patch } : entry)); }
  function reorder(index: number, direction: -1 | 1) {
    const next = [...ordered]; const target = index + direction; if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onSave(next.map((entry, order) => ({ ...entry, order })));
  }
  function add() {
    const name = newName.trim(); if (!name) return;
    onSave([...ordered, { id: id(), name, days: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '17:00', allDay: false, order: ordered.length }]); setNewName('');
  }
  return <section className="animate-appear">
    <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground" data-testid="button-back-moments"><ArrowLeft size={15} /> Profile</button>
    <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">Your day, your rhythm</p>
    <div className="mt-1 flex items-end justify-between"><div><h1 className="font-serif text-[38px] leading-tight tracking-[-.055em]">Moments</h1><p className="mt-1 text-sm text-muted-foreground">Choose when each context finds you.</p></div><span className="rounded-full bg-secondary px-3 py-1.5 text-[10px] font-semibold text-muted-foreground">{moments.length} saved</span></div>
    <div className="mt-5 space-y-3">{ordered.map((entry, index) => <article key={entry.id} className="rounded-2xl border border-border bg-card p-4" data-testid={`moment-card-${entry.id}`}>
      <div className="flex items-center gap-2"><input value={entry.name} onChange={event => { if (event.target.value.trim()) update(entry.id, { name: event.target.value }); }} maxLength={36} aria-label={`Moment name ${entry.name}`} className="min-w-0 flex-1 border-b border-transparent bg-transparent py-1 font-semibold outline-none focus:border-primary" data-testid={`input-moment-name-${entry.id}`} />
        <button type="button" onClick={() => reorder(index, -1)} disabled={!index} aria-label={`Move ${entry.name} up`} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-secondary disabled:opacity-30"><ChevronUp size={17} /></button>
        <button type="button" onClick={() => reorder(index, 1)} disabled={index === ordered.length - 1} aria-label={`Move ${entry.name} down`} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-secondary disabled:opacity-30"><ChevronDown size={17} /></button>
        <button type="button" onClick={() => onDelete(entry)} aria-label={`Delete ${entry.name}`} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"><Trash2 size={15} /></button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">{WEEKDAYS.map(day => <button key={day.id} type="button" aria-pressed={entry.days.includes(day.id)} onClick={() => update(entry.id, { days: entry.days.includes(day.id) ? entry.days.filter(value => value !== day.id) : [...entry.days, day.id].sort() })} className={`min-w-10 rounded-full border px-2 py-1.5 text-[10px] font-semibold ${entry.days.includes(day.id) ? 'border-primary bg-accent/50 text-foreground' : 'border-border text-muted-foreground'}`} data-testid={`moment-day-${entry.id}-${day.id}`}>{day.short}</button>)}</div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground"><input type="checkbox" checked={entry.allDay} onChange={event => update(entry.id, { allDay: event.target.checked })} className="h-4 w-4 accent-primary" data-testid={`moment-allday-${entry.id}`} />All day</label>
        {!entry.allDay && <div className="flex items-center gap-2"><input type="time" aria-label={`${entry.name} start time`} value={entry.startTime} onChange={event => { if (/^([01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) update(entry.id, { startTime: event.target.value }); }} className="rounded-lg border border-border bg-secondary px-2 py-2 text-xs" data-testid={`moment-start-${entry.id}`} /><span className="text-xs text-muted-foreground">to</span><input type="time" aria-label={`${entry.name} end time`} value={entry.endTime} onChange={event => { if (/^([01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) update(entry.id, { endTime: event.target.value }); }} className="rounded-lg border border-border bg-secondary px-2 py-2 text-xs" data-testid={`moment-end-${entry.id}`} /></div>}
      </div>
    </article>)}</div>
    <form className="mt-4 flex gap-2 rounded-2xl border border-dashed border-border bg-card p-3" onSubmit={event => { event.preventDefault(); add(); }}>
      <input value={newName} onChange={event => setNewName(event.target.value)} maxLength={36} placeholder="A new moment…" aria-label="New moment name" className="min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground" data-testid="input-new-moment" />
      <button type="submit" disabled={!newName.trim()} className="flex h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-semibold text-background disabled:opacity-40" data-testid="button-add-moment"><Plus size={14} />Add</button>
    </form>
  </section>;
}
function TagPill({ tag }: { tag?: Tag }) {
  if (!tag) return <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Untagged</span>;
  return <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`tag-pill-${tag.id}`}>{tag.name}</span>;
}
function MemoryCard({ item, tags, archived = false, onDone, onEdit, onPreview, onRestore, onDelete, onToggleChecklist }: {
  item: SavedItem; tags: Tag[]; archived?: boolean; onDone: () => void; onEdit: () => void;
  onPreview: (url: string) => void; onRestore?: () => void; onDelete?: () => void;
  onToggleChecklist?: (rowId: string) => void;
}) {
  const tag = tags.find(entry => entry.id === item.tagId);
  const domain = item.url ? (() => { try { return new URL(item.url).hostname.replace(/^www\./, ''); } catch { return item.url; } })() : '';
  return <article className="card-lift overflow-hidden rounded-[20px] border border-border bg-card" data-testid={`card-memory-${item.id}`}>
    {item.kind === 'photo' && item.photoDataUrl && <button type="button" onClick={() => onPreview(item.photoDataUrl!)} className="block w-full" aria-label="Expand saved photo" data-testid={`button-preview-${item.id}`}><img src={item.photoDataUrl} alt={item.title || 'Saved photo'} className="h-48 w-full object-cover" data-testid={`img-photo-${item.id}`} /></button>}
    {item.kind === 'link' && item.thumbnailUrl && <a href={item.url} target="_blank" rel="noreferrer" className="block" aria-label={`Open ${item.title}`} data-testid={`link-thumbnail-${item.id}`}><img src={item.thumbnailUrl} alt="" className="h-40 w-full object-cover" /></a>}
    <div className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2"><span className="text-muted-foreground">{item.kind === 'link' ? <Link2 size={13} /> : item.kind === 'photo' ? <ImagePlus size={13} /> : <BookOpen size={13} />}</span>
            <span className="text-[10px] font-semibold uppercase tracking-[.12em] text-muted-foreground">{item.kind}</span>
            {archived && <span className="rounded-full bg-secondary px-2 py-0.5 text-[9px] font-semibold text-muted-foreground">{item.archivedReason === 'expired' ? 'Expired' : 'Done'}</span>}
          </div>
          <h3 className="break-words text-[15px] font-semibold leading-5" data-testid={`text-title-${item.id}`}>{item.title || 'Untitled memory'}</h3>
          {item.kind === 'link' && domain && <p className="mt-1 truncate text-[11px] text-muted-foreground">{domain}</p>}
          {item.text && <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-5 text-muted-foreground">{item.text}</p>}
          {item.checklist && item.checklist.length > 0 && (
            <ul className="mt-2.5 space-y-1.5">
              {item.checklist.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={archived || !onToggleChecklist}
                    onClick={() => onToggleChecklist?.(row.id)}
                    className="flex w-full items-start gap-2 text-left text-[13px] leading-5 transition hover:opacity-80 disabled:cursor-default"
                  >
                    {row.done ? (
                      <CheckSquare size={15} className="mt-0.5 shrink-0 text-primary" />
                    ) : (
                      <Square size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className={row.done ? "line-through text-muted-foreground" : "text-foreground"}>
                      {row.text}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" onClick={onEdit} aria-label={`Edit ${item.title}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" data-testid={`button-edit-${item.id}`}><Pencil size={15} /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><TagPill tag={tag} />{!archived && item.keepFor !== 'forever' && <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 size={11} />{shelfLifeLabel(item.keepFor, item.customShelfLife)}</span>}</div>
        <div className="flex items-center gap-1">
          {archived ? <>
            <button type="button" onClick={onRestore} className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold text-primary hover:bg-secondary" data-testid={`button-restore-${item.id}`}><RotateCcw size={12} />Restore</button>
            <button type="button" onClick={onDelete} aria-label={`Delete ${item.title}`} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive" data-testid={`button-delete-${item.id}`}><Trash2 size={14} /></button>
          </> : <>
            {item.url && <a href={item.url} target="_blank" rel="noreferrer" className="flex h-8 items-center gap-1 rounded-full border border-border px-2.5 text-[10px] font-semibold hover:border-primary/40" data-testid={`button-open-link-${item.id}`}>Open link <ArrowUpRight size={12} /></a>}
            <button type="button" onClick={() => createCalendarEvent(item)} aria-label="Add to calendar" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" data-testid={`button-calendar-${item.id}`}><CalendarDays size={14} /></button>
            <button type="button" onClick={onDone} aria-label="Mark done" className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground hover:bg-primary hover:text-primary-foreground" data-testid={`button-done-${item.id}`}><Check size={15} /></button>
          </>}
        </div>
      </div>
    </div>
  </article>;
}
function createCalendarEvent(item: SavedItem) {
  const start = new Date(); const end = new Date(start.getTime() + 30 * 60_000);
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const details = [item.text, item.url].filter(Boolean).join('\n');
  const params = new URLSearchParams({ action: 'TEMPLATE', text: item.title, details, dates: `${stamp(start)}/${stamp(end)}` });
  window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank', 'noopener,noreferrer');
}
function CloseButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label="Close dialog" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-secondary" data-testid="button-close-dialog"><X size={17} /></button>;
}
function ModalFrame({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={title} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[26px] border border-border bg-background p-5 shadow-2xl animate-appear sm:rounded-[26px]">
      <div className="mb-4 flex items-start justify-between"><div>{eyebrow && <p className="text-[10px] font-bold uppercase tracking-[.16em] text-primary">{eyebrow}</p>}<h2 className="mt-0.5 font-serif text-[25px] font-semibold tracking-tight">{title}</h2></div><CloseButton onClick={onClose} /></div>
      {children}
    </div>
  </div>;
}
type LinkPreview = { title: string; thumbnailUrl?: string; warning?: string };
async function fetchLinkPreview(url: string): Promise<LinkPreview> {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase();
  const isYoutube = host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com');
  let title = '';
  let thumbnailUrl = '';
  let noembedSucceeded = false;
  const requestJson = async (endpoint: string) => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint, { signal: controller.signal });
      if (!response.ok) throw new Error('Preview request failed.');
      return await response.json() as { title?: string; thumbnail_url?: string; error?: string };
    } finally {
      window.clearTimeout(timeout);
    }
  };
  try {
    const data = await requestJson(`https://noembed.com/embed?url=${encodeURIComponent(url)}`);
    if (data.error || !data.title?.trim()) throw new Error('No page title returned.');
    title = data.title.trim();
    thumbnailUrl = data.thumbnail_url ? safeUrl(data.thumbnail_url) || '' : '';
    noembedSucceeded = true;
  } catch {
    // Continue with the provider fallback below, or use the domain for other links.
  }
  if (isYoutube && (!title || !thumbnailUrl)) {
    try {
      const data = await requestJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
      title ||= data.title?.trim() || '';
      thumbnailUrl ||= data.thumbnail_url ? safeUrl(data.thumbnail_url) || '' : '';
    } catch {
      // A YouTube thumbnail can still be constructed from its public video ID.
    }
    if (!thumbnailUrl) {
      const videoId = host === 'youtu.be'
        ? parsed.pathname.split('/').filter(Boolean)[0]
        : parsed.searchParams.get('v');
      if (videoId && /^[\w-]{6,20}$/.test(videoId)) {
        thumbnailUrl = `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
      }
    }
  }
  if (!title) title = isYoutube ? 'YouTube video' : host.replace(/^www\./, '');
  return {
    title,
    thumbnailUrl: thumbnailUrl || undefined,
    warning: noembedSucceeded || isYoutube ? undefined : 'Could not fetch a page preview. You can still save this link.',
  };
}
function ChecklistEditor({
  items,
  onChange,
}: {
  items: ChecklistItem[];
  onChange: (next: ChecklistItem[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const addRow = () => {
    const clean = draft.trim();
    if (!clean) return;
    onChange([...items, { id: id(), text: clean.slice(0, 140), done: false }]);
    setDraft("");
  };
  return (
    <div className="mt-3">
      <span className="mb-1.5 block text-xs font-semibold">Mini checklist (optional)</span>
      {items.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {items.map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/50 px-3 py-1.5 text-xs"
            >
              <span className="truncate">{row.text}</span>
              <button
                type="button"
                onClick={() => onChange(items.filter((r) => r.id !== row.id))}
                aria-label="Remove checklist item"
                className="text-muted-foreground hover:text-destructive"
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addRow();
            }
          }}
          placeholder="Add a step or item…"
          className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-2 text-xs outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={addRow}
          className="rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold hover:border-primary/40"
        >
          Add
        </button>
      </div>
    </div>
  );
}
function CaptureModal({ tags, defaultKeepFor, defaultCustomShelfLife, clipboardLink, onClearClipboardLink, onQuickSaveUrl, onClose, onSave, notify }: { tags: Tag[]; defaultKeepFor: KeepFor; defaultCustomShelfLife?: CustomShelfLife; clipboardLink?: string | null; onClearClipboardLink?: () => void; onQuickSaveUrl?: (url: string) => void; onClose: () => void; onSave: (item: Omit<SavedItem, 'id' | 'createdAt'>) => void; notify: (message: string) => void }) {
  const [mode, setMode] = useState<Mode>('note');
  const [text, setText] = useState('');
    const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [photo, setPhoto] = useState('');
  const [keepFor, setKeepFor] = useState<KeepFor>(defaultKeepFor);
  const [customShelfLife, setCustomShelfLife] = useState<CustomShelfLife>(defaultCustomShelfLife || { mode: 'duration', amount: 3, unit: 'days' });
  const [tagId, setTagId] = useState<string | undefined>();
  const [manualTag, setManualTag] = useState(false);
  const [loadingLink, setLoadingLink] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linkThumbnail, setLinkThumbnail] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const linkLookup = useRef<{ url: string; promise: Promise<LinkPreview> } | null>(null);
  const autoInput = mode === 'note' ? `${title} ${text}` : `${url} ${title}`;
  const matchedTag = useMemo(() => autoTag(autoInput, tags), [autoInput, tags]);
  const selectedTag = manualTag ? tagId : matchedTag || tagId;
  useEffect(() => { if (!manualTag && matchedTag) setTagId(matchedTag); }, [manualTag, matchedTag]);
  function lookupLink(raw: string): Promise<LinkPreview> {
    const valid = safeUrl(raw);
    if (!valid) return Promise.resolve({ title: '' });
    if (linkLookup.current?.url === valid) return linkLookup.current.promise;
    setLoadingLink(true);
    setLinkError('');
    const entry = { url: valid, promise: fetchLinkPreview(valid) };
    linkLookup.current = entry;
    void entry.promise.then(result => {
      if (linkLookup.current !== entry) return;
      setTitle(current => current.trim() ? current : result.title);
      setLinkThumbnail(result.thumbnailUrl || '');
      setLinkError(result.warning || '');
      setLoadingLink(false);
    });
    return entry.promise;
  }
  async function handlePhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { notify('Choose an image file to save a photo.'); return; }
    try { setPhoto(await compressImage(file)); }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not process that photo.'); }
  }
  async function submit() {
    if (keepFor === 'custom' && customShelfLife.mode === 'date' && !customShelfLife.date) { notify('Choose an expiry date.'); return; }
    const expiresAt = expiryFor(keepFor, customShelfLife);
    const savedChecklist = checklist.length ? checklist : undefined;
    if (mode === 'note') {
      const body = text.trim();
      if (!body && !savedChecklist) { notify('Write a little something first.'); return; }
      const fallbackTitle = body ? body.split('\n').at(0)!.slice(0, 70) : savedChecklist!.at(0)!.text.slice(0, 70);
      onSave({ kind: 'note', title: title.trim() || fallbackTitle, text: body || undefined, checklist: savedChecklist, tagId: selectedTag, keepFor, customShelfLife: keepFor === 'custom' ? customShelfLife : undefined, expiresAt });
    } else if (mode === 'link') {
      const valid = safeUrl(url); if (!valid) { setLinkError('Add a valid http or https link.'); return; }
      setLoadingLink(true);
      const metadata = await lookupLink(valid);
      const hostname = new URL(valid).hostname.replace(/^www\./, '');
      onSave({ kind: 'link', title: title.trim() || metadata.title || hostname, url: valid, thumbnailUrl: metadata.thumbnailUrl || linkThumbnail || undefined, text: text.trim() || undefined, checklist: savedChecklist, tagId: selectedTag, keepFor, customShelfLife: keepFor === 'custom' ? customShelfLife : undefined, expiresAt });
    } else {
      if (!photo) { notify('Choose a photo to save.'); return; }
      onSave({ kind: 'photo', title: title.trim() || text.trim() || 'A photo to remember', text: text.trim() || undefined, checklist: savedChecklist, photoDataUrl: photo, tagId: selectedTag, keepFor, customShelfLife: keepFor === 'custom' ? customShelfLife : undefined, expiresAt });
    }
  }
  return <ModalFrame title="Save a memory" eyebrow="Capture in a moment" onClose={onClose}>
    {clipboardLink && (
      <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-accent/40 p-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground">Save link from clipboard?</p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{clipboardLink}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => onQuickSaveUrl?.(clipboardLink)} className="rounded-full bg-foreground px-3 py-1.5 text-[11px] font-semibold text-background">Save</button>
          <button type="button" onClick={onClearClipboardLink} aria-label="Ignore" className="rounded-full p-1 text-muted-foreground"><X size={14} /></button>
        </div>
      </div>
    )}    
    <div className="mb-4 grid grid-cols-3 rounded-full border border-border bg-secondary p-1" role="tablist" aria-label="Capture type">
      {(['note', 'link', 'photo'] as Mode[]).map(option => <button key={option} type="button" role="tab" aria-selected={mode === option} onClick={() => setMode(option)}
        className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold capitalize ${mode === option ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`} data-testid={`tab-capture-${option}`}>{option === 'note' ? <BookOpen size={13} /> : option === 'link' ? <Link2 size={13} /> : <ImagePlus size={13} />}{option}</button>)}
    </div>
    {mode === 'link' && <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">Link</span><input type="url" value={url} onChange={event => { setUrl(event.target.value); setTitle(''); setLinkThumbnail(''); setLinkError(''); setLoadingLink(false); linkLookup.current = null; }} onBlur={() => { if (safeUrl(url)) void lookupLink(url); }} onPaste={event => window.setTimeout(() => { const value = (event.target as HTMLInputElement).value; if (safeUrl(value)) void lookupLink(value); }, 0)} placeholder="https://…" className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-link-url" />{loadingLink && <span className="mt-1 block text-[11px] text-muted-foreground">Finding the page details…</span>}{linkError && <span className="mt-1 block text-[11px] text-primary">{linkError}</span>}</label>}
    {mode === 'photo' && <div className="mb-3">
      <input ref={fileRef} type="file" accept="image/*" onChange={event => void handlePhoto(event.target.files?.[0])} className="hidden" data-testid="input-photo-file" />
      {photo ? <div className="relative overflow-hidden rounded-2xl"><img src={photo} alt="Selected photo preview" className="h-44 w-full object-cover" /><button type="button" onClick={() => { setPhoto(''); if (fileRef.current) fileRef.current.value = ''; }} className="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white" aria-label="Remove selected photo" data-testid="button-remove-photo"><X size={15} /></button></div>
        : <button type="button" onClick={() => fileRef.current?.click()} className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card text-muted-foreground hover:border-primary/50" data-testid="button-choose-photo"><ImagePlus size={23} /><span className="text-xs font-semibold">Choose or take a photo</span><span className="text-[10px]">Compressed for this device</span></button>}
    </div>}
    {mode !== 'note' && <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">{mode === 'link' ? 'Give it a name' : 'Caption (optional)'}</span><input value={title} onChange={event => setTitle(event.target.value)} placeholder={mode === 'link' ? 'Page title' : 'What should future you know?'} className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-capture-title" /></label>}
    <label className="block"><span className="mb-1.5 block text-xs font-semibold">{mode === 'note' ? 'Your note' : mode === 'link' ? 'A note (optional)' : 'Extra detail (optional)'}</span><textarea value={text} onChange={event => setText(event.target.value)} rows={mode === 'note' ? 4 : 2} placeholder={mode === 'note' ? 'Type it before you forget…' : 'Add a little context…'} className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-3 text-sm leading-5 outline-none focus:border-primary" data-testid="input-capture-text" /></label>
    <ChecklistEditor items={checklist} onChange={setChecklist} />
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold">Tag</span>{matchedTag && !manualTag && <span className="rounded-full bg-secondary px-2 py-1 text-[10px] font-medium text-primary" data-testid="badge-auto-tagged">Auto-tagged</span>}</div>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setManualTag(true); setTagId(undefined); }} className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${!selectedTag ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground'}`} data-testid="button-tag-none">No tag</button>
        {tags.map(tag => <button key={tag.id} type="button" onClick={() => { setManualTag(true); setTagId(tag.id); }} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${selectedTag === tag.id ? 'ring-2 ring-primary/60 ring-offset-1 ring-offset-background' : ''}`} style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`button-select-tag-${tag.id}`}>{tag.name}</button>)}</div>
    </div>
     <div className="mt-4"><span className="text-xs font-semibold">Keep for</span><KeepSelector value={keepFor} customValue={customShelfLife} onChange={(value, custom) => { setKeepFor(value); if (custom) setCustomShelfLife(custom); }} testPrefix="capture-keep" /></div>
    <button type="button" onClick={submit} className="mt-5 w-full rounded-full bg-foreground py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90" data-testid="button-save-memory">Save to Recall</button>
  </ModalFrame>;
}

function EditModal({ item, tags, onClose, onSave }: { item: SavedItem; tags: Tag[]; onClose: () => void; onSave: (item: SavedItem) => void }) {
  const [title, setTitle] = useState(item.title);
  const [text, setText] = useState(item.text || '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(item.checklist || []);
  const [tagId, setTagId] = useState(item.tagId || '');
  const [keepFor, setKeepFor] = useState(item.keepFor);
  const [customShelfLife, setCustomShelfLife] = useState<CustomShelfLife>(item.customShelfLife || { mode: 'duration', amount: 3, unit: 'days' });
  function submit() {
    onSave({
      ...item,
      title: title.trim() || 'Untitled memory',
      text: text.trim() || undefined,
      checklist: checklist.length ? checklist : undefined,
      tagId: tagId || undefined,
      keepFor,
      customShelfLife: keepFor === 'custom' ? customShelfLife : undefined,
      expiresAt: item.archivedAt ? item.expiresAt : expiryFor(keepFor, customShelfLife),
    });
  }
  return <ModalFrame title="Edit memory" eyebrow="Make it yours" onClose={onClose}>
    <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">Title</span><input value={title} onChange={event => setTitle(event.target.value)} className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-edit-title" /></label>
    <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">{item.kind === 'photo' ? 'Caption' : item.kind === 'link' ? 'Note' : 'Note text'}</span><textarea value={text} onChange={event => setText(event.target.value)} rows={3} className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-edit-text" /></label>
    <ChecklistEditor items={checklist} onChange={setChecklist} />
    {item.url && <div className="mb-3 mt-3 rounded-xl bg-secondary px-3 py-2 text-xs text-muted-foreground"><ExternalLink size={13} className="mr-1 inline" />{item.url}</div>}
    <div className="mb-4 mt-4"><span className="text-xs font-semibold">Tag</span><div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={() => setTagId('')} className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${!tagId ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground'}`} data-testid="edit-tag-none">No tag</button>{tags.map(tag => <button key={tag.id} type="button" onClick={() => setTagId(tag.id)} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${tagId === tag.id ? 'ring-2 ring-primary/60' : ''}`} style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`edit-tag-${tag.id}`}>{tag.name}</button>)}</div></div>
    <span className="text-xs font-semibold">Keep for</span><KeepSelector value={keepFor} customValue={customShelfLife} onChange={(value, custom) => { setKeepFor(value); if (custom) setCustomShelfLife(custom); }} testPrefix="edit-keep" />
    <button type="button" onClick={submit} className="mt-5 w-full rounded-full bg-foreground py-3 text-sm font-semibold text-background" data-testid="button-save-edit">Save changes</button>
  </ModalFrame>;
}

function TagEditor({ tag, moments: availableMoments, customColors = [], onSaveCustomColors, onClose, onSave }: { tag: Tag; moments: Moment[]; customColors?: string[]; onSaveCustomColors?: (colors: string[]) => void; onClose: () => void; onSave: (tag: Tag) => void }) {
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [keywords, setKeywords] = useState(tag.triggerKeywords.join(', '));
  const [moments, setMoments] = useState<string[]>(tag.contextMoments.filter(value => availableMoments.some(entry => entry.id === value)));
  const [shareCode, setShareCode] = useState(tag.shareCode || '');
  const [copiedCode, setCopiedCode] = useState(false);

  function toggle(momentId: string) { setMoments(previous => previous.includes(momentId) ? previous.filter(value => value !== momentId) : [...previous, momentId]); }
  function submit() {
    const cleanName = name.trim(); if (!cleanName) return;
    onSave({
      ...tag,
      name: cleanName,
      color,
      triggerKeywords: [...new Set(keywords.split(',').map(value => value.trim()).filter(Boolean))],
      contextMoments: moments,
      shareCode: shareCode.trim() ? shareCode.trim().toUpperCase() : undefined,
    });
  }
  return <ModalFrame title={tag.name ? 'Edit tag' : 'New tag'} eyebrow="Make a useful little label" onClose={onClose}>
    <label className="mb-4 block"><span className="mb-1.5 block text-xs font-semibold">Tag name</span><input value={name} onChange={event => setName(event.target.value)} autoFocus maxLength={30} placeholder="A name you'll remember" className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-tag-name" /></label>
     <div className="mb-4"><span className="mb-2 block text-xs font-semibold">Color</span>
       <CustomColorPicker color={color} onChange={setColor} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {customColors.map(swatch => (
          <div key={swatch} className="relative">
            <button
              type="button"
              aria-label={`Choose ${swatch}`}
              aria-pressed={color.toUpperCase() === swatch.toUpperCase()}
              onClick={() => setColor(swatch)}
              className={`h-8 w-8 rounded-full border border-border ${color.toUpperCase() === swatch.toUpperCase() ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}
              style={{ backgroundColor: swatch }}
            />
            <button
              type="button"
              aria-label={`Remove ${swatch}`}
              onClick={() => onSaveCustomColors?.(customColors.filter(c => c.toUpperCase() !== swatch.toUpperCase()))}
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-foreground text-[9px] font-bold text-background shadow"
            >
              ×
            </button>
          </div>
        ))}
        {/^#[0-9a-f]{6}$/i.test(color) && !customColors.some(c => c.toUpperCase() === color.toUpperCase()) && (
          <button
            type="button"
            onClick={() => onSaveCustomColors?.([...customColors, color.toUpperCase()])}
            className="flex h-8 items-center gap-1 rounded-full border border-dashed border-primary/60 bg-secondary px-2.5 text-[11px] font-semibold text-primary hover:bg-accent/50"
          >
            + Save
          </button>
        )}
        {customColors.length !== COLORS.length || customColors.some((c, i) => c.toUpperCase() !== COLORS[i]?.toUpperCase()) ? (
          <button
            type="button"
            onClick={() => onSaveCustomColors?.([...COLORS])}
            className="px-1.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground"
          >
            Reset
          </button>
        ) : null}
        <label className="ml-auto flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5"><span className="text-[10px] font-semibold uppercase text-muted-foreground">Hex</span><input value={color} onChange={event => { if (/^#[0-9a-fA-F]{0,6}$/.test(event.target.value)) setColor(event.target.value); }} onBlur={() => { if (!/^#[0-9a-f]{6}$/i.test(color)) setColor(tag.color); }} maxLength={7} className="w-[76px] bg-transparent font-mono text-xs uppercase outline-none" aria-label="Tag color hex code" data-testid="input-tag-color-hex" /></label>
        <span className="rounded-full px-3 py-1.5 text-[11px] font-semibold" style={{ backgroundColor: color, color: readableColor(/^#[0-9a-f]{6}$/i.test(color) ? color : tag.color) }} data-testid="preview-tag-pill">{name || 'Preview tag'}</span>
      </div>
     </div>
     <fieldset className="mb-4"><legend className="mb-2 text-xs font-semibold">Show up in these moments</legend><div className="grid grid-cols-2 gap-2">{[...availableMoments].sort((a, b) => a.order - b.order).map(entry => <button key={entry.id} type="button" aria-pressed={moments.includes(entry.id)} onClick={() => toggle(entry.id)} className={`rounded-xl border px-2.5 py-2.5 text-left text-[11px] font-medium ${moments.includes(entry.id) ? 'border-primary/60 bg-accent/50 text-foreground' : 'border-border bg-card text-muted-foreground'}`} data-testid={`moment-toggle-${entry.id}`}>{moments.includes(entry.id) && <Check size={12} className="mr-1 inline" />}{entry.name}</button>)}</div></fieldset>
    <label className="block"><span className="mb-1.5 block text-xs font-semibold">Trigger keywords</span><textarea value={keywords} onChange={event => setKeywords(event.target.value)} rows={2} placeholder="flowers, gift, birthday" className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-tag-keywords" /><small className="mt-1 block text-[10px] text-muted-foreground">Comma-separated. Longer matches take priority.</small></label>

    <div className="mt-4 rounded-2xl border border-border bg-secondary/40 p-3.5">
      <div className="flex items-center gap-1.5">
        <Users size={14} className="text-primary" />
        <span className="text-xs font-semibold">Shared Tag Board (optional)</span>
      </div>
      <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
        Link a code so items saved under this tag sync with someone else—while keeping the rest of your vault private.
      </p>
      {shareCode ? (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <span className="font-mono text-xs font-bold tracking-wider">{shareCode}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(shareCode);
                setCopiedCode(true);
                window.setTimeout(() => setCopiedCode(false), 1800);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-1 text-[10px] font-semibold"
            >
              <Copy size={11} /> {copiedCode ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => setShareCode('')}
              className="rounded-full px-2 py-1 text-[10px] font-semibold text-muted-foreground hover:text-destructive"
            >
              Unlink
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShareCode(generateSyncCode('TAG'))}
            className="rounded-full bg-foreground px-3 py-1.5 text-[11px] font-semibold text-background hover:opacity-90"
          >
            Create share code
          </button>
          <button
            type="button"
            onClick={() => {
              const entered = window.prompt('Enter a Shared Tag Code (e.g. TAG-82K9):');
              if (entered && entered.trim()) setShareCode(entered.trim().toUpperCase());
            }}
            className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold hover:border-primary/40"
          >
            Join with code
          </button>
        </div>
      )}
    </div>

    <button type="button" onClick={submit} disabled={!name.trim()} className="mt-5 w-full rounded-full bg-foreground py-3 text-sm font-semibold text-background disabled:opacity-40" data-testid="button-save-tag">Save tag</button>
  </ModalFrame>;
}
function hexToHsv(hex: string) {
  const raw = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : 'd99a78';
  const r = parseInt(raw.slice(0, 2), 16) / 255;
  const g = parseInt(raw.slice(2, 4), 16) / 255;
  const b = parseInt(raw.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToHex(h: number, s: number, v: number) {
  const sat = s / 100, val = v / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = val - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function CustomColorPicker({ color, onChange }: { color: string; onChange: (color: string) => void }) {
  const initial = hexToHsv(color);
  const [hue, setHue] = useState(initial.h);
  const [sv, setSv] = useState({ s: initial.s, v: initial.v });
  const [lastColor, setLastColor] = useState(color.toUpperCase());

  useEffect(() => {
    const upper = color.toUpperCase();
    if (lastColor !== upper && /^#[0-9A-F]{6}$/.test(upper)) {
      const next = hexToHsv(upper);
      setLastColor(upper);
      if (next.s > 0 && next.v > 0) setHue(next.h);
      setSv({ s: next.s, v: next.v });
    }
  }, [color, lastColor]);

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const s = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    const v = Math.max(0, Math.min(100, (1 - (event.clientY - rect.top) / rect.height) * 100));
    setSv({ s, v });
    const nextHex = hsvToHex(hue, s, v);
    setLastColor(nextHex);
    onChange(nextHex);
  }

  return (
    <div>
      <div
        className="sl-picker relative h-36 w-full overflow-hidden rounded-xl border border-border"
        style={{ backgroundColor: `hsl(${hue} 100% 50%)` }}
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); pick(event); }}
        onPointerMove={event => { if (event.buttons) pick(event); }}
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuetext={`Saturation ${Math.round(sv.s)}%, brightness ${Math.round(sv.v)}%`}
        tabIndex={0}
      >
        <span
          className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_5px_rgba(0,0,0,.45)]"
          style={{ left: `${sv.s}%`, top: `${100 - sv.v}%` }}
        />
      </div>
      <label className="mt-3 flex items-center gap-3">
        <span className="w-10 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Hue</span>
        <input
          type="range"
          min="0"
          max="360"
          value={hue}
          onChange={event => {
            const next = Number(event.target.value);
            setHue(next);
            const nextHex = hsvToHex(next, sv.s, sv.v);
            setLastColor(nextHex);
            onChange(nextHex);
          }}
          className="h-8 min-w-0 flex-1 cursor-pointer accent-primary hue-track"
          aria-label="Hue"
          data-testid="input-tag-hue"
        />
        <span className="h-6 w-6 rounded-full border border-border" style={{ backgroundColor: `hsl(${hue} 100% 50%)` }} />
      </label>
    </div>
  );
}
function ConfirmDialog({ title, text, confirmLabel = 'Delete memory', onCancel, onConfirm }: { title: string; text: string; confirmLabel?: string; onCancel: () => void; onConfirm: () => void }) {
  return <ModalFrame title={title} onClose={onCancel}><p className="text-sm leading-6 text-muted-foreground">{text}</p><div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={onCancel} className="rounded-full border border-border py-2.5 text-xs font-semibold" data-testid="button-cancel-delete">Cancel</button><button type="button" onClick={onConfirm} className="rounded-full bg-destructive py-2.5 text-xs font-semibold text-destructive-foreground" data-testid="button-confirm-delete">{confirmLabel}</button></div></ModalFrame>;
}
function Router() { return <Switch><Route path="/" component={RecallApp} /><Route><RecallApp /></Route></Switch>; }
export default function App() {
  return (
    <>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Router />
      </WouterRouter>
      <InstallBanner />
    </>
  );
}
