import { useEffect, useMemo, useRef, useState } from 'react';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import {
  Archive, ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronDown, Clock3, ExternalLink,
  FileDown, FileUp, Filter, ImagePlus, Link2, Moon, Pencil, Plus, Search, Shuffle, Sun,
  Tag as TagIcon, Trash2, X, BookOpen, Inbox, Sparkles, RotateCcw,
} from 'lucide-react';
import {
  archiveExpired, autoTag, COLORS, compressImage, expiryFor, KeepFor, MOMENTS, momentNow, parseBackup,
  Moment, persistVault, Profile, readVault, readableColor, safeUrl, SavedItem, Tag, Theme, Vault,
} from '@/lib/recall';

type Screen = 'now' | 'saved' | 'profile' | 'tags';
type Mode = 'note' | 'link' | 'photo';
const keepOptions: { value: KeepFor; label: string }[] = [
  { value: '24h', label: '24 hours' }, { value: '7d', label: '7 days' }, { value: 'forever', label: 'Forever' },
];
const momentLabel: Record<Moment, string> = {
  'Morning Briefing': 'Morning briefing', 'Out & Running Errands': 'Out & running errands',
  'Free 15 Mins': 'Free 15 mins', Weekend: 'Weekend',
};
function id() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function dateLabel() { return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()); }

function RecallApp() {
  const [vault, setVault] = useState<Vault>(() => readVault());
  const [screen, setScreen] = useState<Screen>('now');
  const [moment, setMoment] = useState<Moment>(() => momentNow());
  const [captureOpen, setCaptureOpen] = useState(false);
  const [editItem, setEditItem] = useState<SavedItem | null>(null);
  const [surprise, setSurprise] = useState<SavedItem | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [archivedView, setArchivedView] = useState(false);
  const [query, setQuery] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [tagDraft, setTagDraft] = useState<Tag | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const [location, setLocation] = useLocation();

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2800); };
  const updateVault = (next: Vault, message?: string) => {
    if (!persistVault(next)) { notify('Your browser storage is full. Remove a photo or export a backup, then try again.'); return false; }
    setVault(next); if (message) notify(message); return true;
  };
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
  useEffect(() => { document.documentElement.classList.toggle('dark', vault.profile.theme === 'dark'); }, [vault.profile.theme]);
  useEffect(() => {
    if (!location || location === '/') return;
    setLocation('/');
  }, [location, setLocation]);

  const activeItems = useMemo(() => vault.items.filter(item => !item.archivedAt), [vault.items]);
  const archivedItems = useMemo(() => vault.items.filter(item => !!item.archivedAt), [vault.items]);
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
  function archiveItem(item: SavedItem, reason = 'done') {
    updateVault({ ...vault, items: vault.items.map(current => current.id === item.id
      ? { ...current, archivedAt: new Date().toISOString(), archivedReason: reason } : current) }, reason === 'done' ? 'Tucked away. Nice work.' : 'Moved to archive.');
  }
  function restoreItem(item: SavedItem) {
    updateVault({ ...vault, items: vault.items.map(current => current.id === item.id
      ? { ...current, archivedAt: undefined, archivedReason: undefined, expiresAt: expiryFor(current.keepFor) } : current) }, 'Back in your active vault.');
  }
  function deleteItem(itemId: string) {
    updateVault({ ...vault, items: vault.items.filter(item => item.id !== itemId) }, 'Permanently deleted.');
    setPendingDelete(null);
  }
  function saveEdit(item: SavedItem) {
    updateVault({ ...vault, items: vault.items.map(current => current.id === item.id ? item : current) }, 'Changes saved.');
    setEditItem(null);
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
    if (!window.confirm('Importing a backup replaces the memories, tags, and settings currently saved on this device. Export your current vault first if you want to keep a copy. Continue?')) {
      if (importRef.current) importRef.current.value = '';
      return;
    }
    try {
      const next = parseBackup(JSON.parse(await file.text()) as unknown);
      if (updateVault(next)) { setImportMessage('Backup restored successfully.'); setVault(next); }
    } catch (error) { setImportMessage(error instanceof Error ? error.message : 'Could not read this backup.'); }
    if (importRef.current) importRef.current.value = '';
  }
  function clearArchived() {
    if (!archivedItems.length) { notify('Your archive is already clear.'); return; }
    if (window.confirm(`Permanently delete ${archivedItems.length} archived ${archivedItems.length === 1 ? 'memory' : 'memories'}?`)) {
      updateVault({ ...vault, items: activeItems }, 'Archived memories cleared.');
    }
  }
  function saveTag(tag: Tag) {
    const exists = vault.tags.some(current => current.id === tag.id);
    const tags = exists ? vault.tags.map(current => current.id === tag.id ? tag : current) : [...vault.tags, tag];
    if (updateVault({ ...vault, tags }, exists ? 'Tag updated.' : 'Tag created.')) setTagDraft(null);
  }
  function removeTag(tagId: string) {
    if (!window.confirm('Delete this tag? Saved memories will stay in your vault without a tag.')) return;
    updateVault({ ...vault, tags: vault.tags.filter(tag => tag.id !== tagId), items: vault.items.map(item => item.tagId === tagId ? { ...item, tagId: undefined } : item) }, 'Tag removed.');
    if (filterTag === tagId) setFilterTag('');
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
            <span className="flex h-9 w-9 items-center justify-center rounded-[13px] bg-primary text-primary-foreground"><Sparkles size={17} strokeWidth={1.8} /></span>
            <span className="font-serif text-[22px] font-semibold tracking-[-.04em]">Recall</span>
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:block">{vault.profile.displayName}</span>
            <button type="button" onClick={() => setScreen('profile')} aria-label="Open profile" data-testid="button-profile"
              className={`flex h-10 w-10 items-center justify-center rounded-full border border-border bg-secondary font-serif text-sm font-semibold hover:border-primary/40 ${screen === 'profile' ? 'ring-2 ring-primary/30' : ''}`}>
              {(vault.profile.displayName.trim()[0] || 'R').toUpperCase()}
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
          <div className="mt-6 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Choose a context moment">
            {MOMENTS.map(entry => <button key={entry} type="button" role="tab" aria-selected={moment === entry} onClick={() => setMoment(entry)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-[11px] font-medium transition-colors ${moment === entry ? 'bg-foreground text-background' : 'border border-border bg-card text-muted-foreground hover:text-foreground'}`}
              data-testid={`moment-${entry.toLowerCase().replaceAll(' ', '-')}`}>{momentLabel[entry]}</button>)}
          </div>
          <div className="mb-4 mt-5 flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">{nowItems.length} {nowItems.length === 1 ? 'memory' : 'memories'} for this moment</p>
            <button type="button" onClick={() => { setScreen('saved'); setArchivedView(false); }} className="text-xs font-semibold text-primary hover:underline" data-testid="link-all-saved">Browse all</button>
          </div>
          {nowItems.length ? <div className="space-y-3">{nowItems.map(item => <MemoryCard key={item.id} item={item} tags={vault.tags}
            onDone={() => archiveItem(item)} onEdit={() => setEditItem(item)} onPreview={setPreview} />)}</div> : <EmptyState icon={<Inbox size={21} />} title="Nothing asking for you here." text="Save a note, link, or photo. It will find its way back when the moment fits." action={() => setCaptureOpen(true)} />}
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
          <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
            <button type="button" onClick={() => setFilterTag('')} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${!filterTag ? 'bg-foreground text-background' : 'border border-border bg-card text-muted-foreground'}`} data-testid="filter-tag-all"><Filter size={12} className="mr-1 inline" />All tags</button>
            {vault.tags.map(tag => <button key={tag.id} type="button" onClick={() => setFilterTag(filterTag === tag.id ? '' : tag.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${filterTag === tag.id ? 'ring-2 ring-primary/50' : ''}`} style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`filter-tag-${tag.id}`}>{tag.name}</button>)}
          </div>
          <div className="mt-3">
            {filteredItems.length ? <div className="space-y-3">{filteredItems.map(item => <MemoryCard key={item.id} item={item} tags={vault.tags} archived={archivedView}
              onDone={() => archiveItem(item)} onEdit={() => setEditItem(item)} onPreview={setPreview} onRestore={() => restoreItem(item)} onDelete={() => setPendingDelete(item.id)} />)}</div>
              : <EmptyState icon={archivedView ? <Archive size={21} /> : <BookOpen size={21} />} title={archivedView ? 'Your archive is quiet.' : query || filterTag ? 'No matches found.' : 'Your shelf is waiting.'}
                text={archivedView ? 'Finished and expired memories rest here. Restore any you want back.' : 'Keep the useful things. Recall will bring them back at the right time.'} action={archivedView ? undefined : () => setCaptureOpen(true)} />}
          </div>
        </section>}
        {screen === 'profile' && <section className="animate-appear">
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">All yours, all local</p>
          <h1 className="mt-1 font-serif text-[38px] leading-tight tracking-[-.055em]">Your profile</h1>
          <div className="mt-5 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary font-serif text-lg font-semibold">{(vault.profile.displayName[0] || 'R').toUpperCase()}</div>
              <label className="min-w-0 flex-1"><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Display name</span>
                <input value={vault.profile.displayName} maxLength={32} onChange={event => updateProfile({ displayName: event.target.value })} className="mt-0.5 block w-full border-b border-border bg-transparent py-1 text-sm font-semibold outline-none focus:border-primary" data-testid="input-display-name" /></label>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <StatCard label="Total saved" value={vault.items.length} icon={<BookOpen size={16} />} />
            <StatCard label="Cleared this week" value={vault.items.filter(item => item.archivedAt && Date.now() - new Date(item.archivedAt).getTime() < 7 * 86400000).length} icon={<Check size={16} />} />
          </div>
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2"><Clock3 size={16} className="text-primary" /><h2 className="text-sm font-semibold">Default shelf life</h2></div>
              <p className="mt-1 text-xs text-muted-foreground">New memories stay active for…</p>
              <KeepSelector value={vault.profile.defaultKeepFor} onChange={value => updateProfile({ defaultKeepFor: value })} testPrefix="profile-keep" />
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">{vault.profile.theme === 'dark' ? <Moon size={16} className="text-primary" /> : <Sun size={16} className="text-primary" />}<div><h2 className="text-sm font-semibold">Appearance</h2><p className="text-xs text-muted-foreground">Choose the light that feels right.</p></div></div>
                <div className="flex rounded-full border border-border bg-secondary p-1">
                  {(['light', 'dark'] as Theme[]).map(theme => <button key={theme} type="button" onClick={() => updateProfile({ theme })} aria-pressed={vault.profile.theme === theme} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold capitalize ${vault.profile.theme === theme ? 'bg-card shadow-sm' : 'text-muted-foreground'}`} data-testid={`button-theme-${theme}`}>{theme}</button>)}
                </div>
              </div>
            </div>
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
        <nav aria-label="Main navigation" className="safe-bottom fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md items-center justify-around border-t border-border/80 bg-background/95 px-5 pt-2.5 backdrop-blur-md">
          <button type="button" onClick={() => setScreen('now')} aria-current={screen === 'now' ? 'page' : undefined} className={`flex min-w-[76px] flex-col items-center gap-1 py-1 text-[10px] font-semibold ${screen === 'now' ? 'text-primary' : 'text-muted-foreground'}`} data-testid="nav-right-now"><Sparkles size={18} strokeWidth={1.8} /><span>Right now</span></button>
          <button type="button" onClick={() => setCaptureOpen(true)} aria-label="Capture a memory" className="-mt-7 flex h-[58px] w-[58px] items-center justify-center rounded-full border-[5px] border-background bg-primary text-primary-foreground shadow-md transition-transform hover:-translate-y-1 active:scale-95" data-testid="button-capture"><Plus size={23} strokeWidth={2.2} /></button>
          <button type="button" onClick={() => setScreen('saved')} aria-current={screen === 'saved' ? 'page' : undefined} className={`flex min-w-[76px] flex-col items-center gap-1 py-1 text-[10px] font-semibold ${screen === 'saved' ? 'text-primary' : 'text-muted-foreground'}`} data-testid="nav-all-saved"><Archive size={18} strokeWidth={1.8} /><span>All saved</span></button>
        </nav>
      </div>
      {captureOpen && <CaptureModal tags={vault.tags} defaultKeepFor={vault.profile.defaultKeepFor} onClose={() => setCaptureOpen(false)} onSave={addItem} notify={notify} />}
      {editItem && <EditModal item={editItem} tags={vault.tags} onClose={() => setEditItem(null)} onSave={saveEdit} />}
      {tagDraft && <TagEditor tag={tagDraft} onClose={() => setTagDraft(null)} onSave={saveTag} />}
      {surprise && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-5" role="dialog" aria-modal="true" aria-label="Surprise memory">
        <div className="w-full max-w-sm rounded-[26px] border border-border bg-card p-5 shadow-xl animate-appear"><div className="mb-4 flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Shuffle size={14} /> A little nudge</span><CloseButton onClick={() => setSurprise(null)} /></div>
          <MemoryCard item={surprise} tags={vault.tags} onDone={() => { archiveItem(surprise); setSurprise(null); }} onEdit={() => { setEditItem(surprise); setSurprise(null); }} onPreview={setPreview} />
          <button type="button" onClick={surpriseMe} className="mt-3 w-full rounded-full border border-border py-2.5 text-xs font-semibold hover:bg-secondary" data-testid="button-surprise-again">Another nudge</button>
        </div></div>}
      {preview && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3" role="dialog" aria-modal="true" aria-label="Photo preview" onClick={() => setPreview(null)}>
        <button type="button" onClick={() => setPreview(null)} aria-label="Close photo preview" className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white" data-testid="button-close-preview"><X size={20} /></button><img src={preview} alt="Saved photo expanded" className="max-h-[90vh] max-w-full rounded-xl object-contain" onClick={event => event.stopPropagation()} data-testid="img-photo-fullscreen" /></div>}
      {pendingDelete && <ConfirmDialog title="Delete this memory?" text="It will be removed from this device for good." onCancel={() => setPendingDelete(null)} onConfirm={() => deleteItem(pendingDelete)} />}
      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-foreground px-4 py-2.5 text-xs font-medium text-background shadow-lg" data-testid="status-toast">{toast}</div>}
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
function KeepSelector({ value, onChange, testPrefix }: { value: KeepFor; onChange: (value: KeepFor) => void; testPrefix: string }) {
  return <div className="mt-3 grid grid-cols-3 gap-1.5">
    {keepOptions.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
      className={`rounded-full border px-2 py-2 text-[11px] font-semibold transition-colors ${value === option.value ? 'border-foreground bg-foreground text-background' : 'border-border bg-secondary text-muted-foreground hover:text-foreground'}`}
      data-testid={`${testPrefix}-${option.value}`}>{option.label}</button>)}
  </div>;
}
function TagPill({ tag }: { tag?: Tag }) {
  if (!tag) return <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Untagged</span>;
  return <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`tag-pill-${tag.id}`}>{tag.name}</span>;
}
function MemoryCard({ item, tags, archived = false, onDone, onEdit, onPreview, onRestore, onDelete }: {
  item: SavedItem; tags: Tag[]; archived?: boolean; onDone: () => void; onEdit: () => void;
  onPreview: (url: string) => void; onRestore?: () => void; onDelete?: () => void;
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
        </div>
        <button type="button" onClick={onEdit} aria-label={`Edit ${item.title}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" data-testid={`button-edit-${item.id}`}><Pencil size={15} /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><TagPill tag={tag} />{!archived && item.keepFor !== 'forever' && <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 size={11} />{item.keepFor === '24h' ? '24 hours' : '7 days'}</span>}</div>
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
function CaptureModal({ tags, defaultKeepFor, onClose, onSave, notify }: { tags: Tag[]; defaultKeepFor: KeepFor; onClose: () => void; onSave: (item: Omit<SavedItem, 'id' | 'createdAt'>) => void; notify: (message: string) => void }) {
  const [mode, setMode] = useState<Mode>('note');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [photo, setPhoto] = useState('');
  const [keepFor, setKeepFor] = useState<KeepFor>(defaultKeepFor);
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
    const expiresAt = expiryFor(keepFor);
    if (mode === 'note') {
      const body = text.trim(); if (!body) { notify('Write a little something first.'); return; }
      onSave({ kind: 'note', title: title.trim() || body.split('\n')[0].slice(0, 70), text: body, tagId: selectedTag, keepFor, expiresAt });
    } else if (mode === 'link') {
      const valid = safeUrl(url); if (!valid) { setLinkError('Add a valid http or https link.'); return; }
      setLoadingLink(true);
      const metadata = await lookupLink(valid);
      const hostname = new URL(valid).hostname.replace(/^www\./, '');
      onSave({ kind: 'link', title: title.trim() || metadata.title || hostname, url: valid, thumbnailUrl: metadata.thumbnailUrl || linkThumbnail || undefined, text: text.trim() || undefined, tagId: selectedTag, keepFor, expiresAt });
    } else {
      if (!photo) { notify('Choose a photo to save.'); return; }
      onSave({ kind: 'photo', title: title.trim() || text.trim() || 'A photo to remember', text: text.trim() || undefined, photoDataUrl: photo, tagId: selectedTag, keepFor, expiresAt });
    }
  }
  return <ModalFrame title="Save a memory" eyebrow="Capture in a moment" onClose={onClose}>
    <div className="mb-4 grid grid-cols-3 rounded-full border border-border bg-secondary p-1" role="tablist" aria-label="Capture type">
      {(['note', 'link', 'photo'] as Mode[]).map(option => <button key={option} type="button" role="tab" aria-selected={mode === option} onClick={() => setMode(option)}
        className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold capitalize ${mode === option ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`} data-testid={`tab-capture-${option}`}>{option === 'note' ? <BookOpen size={13} /> : option === 'link' ? <Link2 size={13} /> : <ImagePlus size={13} />}{option}</button>)}
    </div>
    {mode === 'link' && <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">Link</span><input type="url" value={url} onChange={event => { setUrl(event.target.value); setTitle(''); setLinkThumbnail(''); setLinkError(''); setLoadingLink(false); linkLookup.current = null; }} onBlur={() => { if (safeUrl(url)) void lookupLink(url); }} onPaste={event => window.setTimeout(() => { const value = (event.target as HTMLInputElement).value; if (safeUrl(value)) void lookupLink(value); }, 0)} placeholder="https://…" className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-link-url" />{loadingLink && <span className="mt-1 block text-[11px] text-muted-foreground">Finding the page details…</span>}{linkError && <span className="mt-1 block text-[11px] text-primary">{linkError}</span>}</label>}
    {mode === 'photo' && <div className="mb-3">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={event => void handlePhoto(event.target.files?.[0])} className="hidden" data-testid="input-photo-file" />
      {photo ? <div className="relative overflow-hidden rounded-2xl"><img src={photo} alt="Selected photo preview" className="h-44 w-full object-cover" /><button type="button" onClick={() => { setPhoto(''); if (fileRef.current) fileRef.current.value = ''; }} className="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white" aria-label="Remove selected photo" data-testid="button-remove-photo"><X size={15} /></button></div>
        : <button type="button" onClick={() => fileRef.current?.click()} className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card text-muted-foreground hover:border-primary/50" data-testid="button-choose-photo"><ImagePlus size={23} /><span className="text-xs font-semibold">Choose or take a photo</span><span className="text-[10px]">Compressed for this device</span></button>}
    </div>}
    {mode !== 'note' && <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">{mode === 'link' ? 'Give it a name' : 'Caption (optional)'}</span><input value={title} onChange={event => setTitle(event.target.value)} placeholder={mode === 'link' ? 'Page title' : 'What should future you know?'} className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-capture-title" /></label>}
    <label className="block"><span className="mb-1.5 block text-xs font-semibold">{mode === 'note' ? 'Your note' : mode === 'link' ? 'A note (optional)' : 'Extra detail (optional)'}</span><textarea value={text} onChange={event => setText(event.target.value)} rows={mode === 'note' ? 4 : 2} placeholder={mode === 'note' ? 'Type it before you forget…' : 'Add a little context…'} className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-3 text-sm leading-5 outline-none focus:border-primary" data-testid="input-capture-text" /></label>
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold">Tag</span>{matchedTag && !manualTag && <span className="rounded-full bg-secondary px-2 py-1 text-[10px] font-medium text-primary" data-testid="badge-auto-tagged">Auto-tagged</span>}</div>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setManualTag(true); setTagId(undefined); }} className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${!selectedTag ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground'}`} data-testid="button-tag-none">No tag</button>
        {tags.map(tag => <button key={tag.id} type="button" onClick={() => { setManualTag(true); setTagId(tag.id); }} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${selectedTag === tag.id ? 'ring-2 ring-primary/60 ring-offset-1 ring-offset-background' : ''}`} style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`button-select-tag-${tag.id}`}>{tag.name}</button>)}</div>
    </div>
    <div className="mt-4"><span className="text-xs font-semibold">Keep for</span><KeepSelector value={keepFor} onChange={setKeepFor} testPrefix="capture-keep" /></div>
    <button type="button" onClick={submit} className="mt-5 w-full rounded-full bg-foreground py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90" data-testid="button-save-memory">Save to Recall</button>
  </ModalFrame>;
}

function EditModal({ item, tags, onClose, onSave }: { item: SavedItem; tags: Tag[]; onClose: () => void; onSave: (item: SavedItem) => void }) {
  const [title, setTitle] = useState(item.title); const [text, setText] = useState(item.text || '');
  const [tagId, setTagId] = useState(item.tagId || ''); const [keepFor, setKeepFor] = useState(item.keepFor);
  function submit() { onSave({ ...item, title: title.trim() || 'Untitled memory', text: text.trim() || undefined, tagId: tagId || undefined, keepFor, expiresAt: item.archivedAt ? item.expiresAt : expiryFor(keepFor) }); }
  return <ModalFrame title="Edit memory" eyebrow="Make it yours" onClose={onClose}>
    <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">Title</span><input value={title} onChange={event => setTitle(event.target.value)} className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-edit-title" /></label>
    <label className="mb-3 block"><span className="mb-1.5 block text-xs font-semibold">{item.kind === 'photo' ? 'Caption' : item.kind === 'link' ? 'Note' : 'Note text'}</span><textarea value={text} onChange={event => setText(event.target.value)} rows={3} className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-edit-text" /></label>
    {item.url && <div className="mb-3 rounded-xl bg-secondary px-3 py-2 text-xs text-muted-foreground"><ExternalLink size={13} className="mr-1 inline" />{item.url}</div>}
    <div className="mb-4"><span className="text-xs font-semibold">Tag</span><div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={() => setTagId('')} className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${!tagId ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground'}`} data-testid="edit-tag-none">No tag</button>{tags.map(tag => <button key={tag.id} type="button" onClick={() => setTagId(tag.id)} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${tagId === tag.id ? 'ring-2 ring-primary/60' : ''}`} style={{ backgroundColor: tag.color, color: readableColor(tag.color) }} data-testid={`edit-tag-${tag.id}`}>{tag.name}</button>)}</div></div>
    <span className="text-xs font-semibold">Keep for</span><KeepSelector value={keepFor} onChange={setKeepFor} testPrefix="edit-keep" />
    <button type="button" onClick={submit} className="mt-5 w-full rounded-full bg-foreground py-3 text-sm font-semibold text-background" data-testid="button-save-edit">Save changes</button>
  </ModalFrame>;
}

function TagEditor({ tag, onClose, onSave }: { tag: Tag; onClose: () => void; onSave: (tag: Tag) => void }) {
  const [name, setName] = useState(tag.name); const [color, setColor] = useState(tag.color);
  const [keywords, setKeywords] = useState(tag.triggerKeywords.join(', ')); const [moments, setMoments] = useState<Moment[]>(tag.contextMoments);
  function toggle(moment: Moment) { setMoments(previous => previous.includes(moment) ? previous.filter(value => value !== moment) : [...previous, moment]); }
  function submit() {
    const cleanName = name.trim(); if (!cleanName) return;
    onSave({ ...tag, name: cleanName, color, triggerKeywords: [...new Set(keywords.split(',').map(value => value.trim()).filter(Boolean))], contextMoments: moments });
  }
  return <ModalFrame title={tag.name ? 'Edit tag' : 'New tag'} eyebrow="Make a useful little label" onClose={onClose}>
    <label className="mb-4 block"><span className="mb-1.5 block text-xs font-semibold">Tag name</span><input value={name} onChange={event => setName(event.target.value)} autoFocus maxLength={30} placeholder="A name you'll remember" className="w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-tag-name" /></label>
    <div className="mb-4"><span className="mb-2 block text-xs font-semibold">Color</span><div className="flex flex-wrap items-center gap-2">
      {COLORS.map(swatch => <button key={swatch} type="button" aria-label={`Choose ${swatch} tag color`} aria-pressed={color === swatch} onClick={() => setColor(swatch)} className={`h-8 w-8 rounded-full border border-border ${color === swatch ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`} style={{ backgroundColor: swatch }} data-testid={`swatch-${swatch.slice(1)}`} />)}
      <label className="relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-border bg-card" title="Choose any color"><input type="color" value={color} onChange={event => setColor(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Custom tag color" data-testid="input-tag-color" /><span className="text-[10px] font-bold" style={{ color }}>Aa</span></label>
      <span className="rounded-full px-3 py-1.5 text-[11px] font-semibold" style={{ backgroundColor: color, color: readableColor(color) }} data-testid="preview-tag-pill">{name || 'Preview tag'}</span>
    </div></div>
    <fieldset className="mb-4"><legend className="mb-2 text-xs font-semibold">Show up in these moments</legend><div className="grid grid-cols-2 gap-2">{MOMENTS.map(moment => <button key={moment} type="button" aria-pressed={moments.includes(moment)} onClick={() => toggle(moment)} className={`rounded-xl border px-2.5 py-2.5 text-left text-[11px] font-medium ${moments.includes(moment) ? 'border-primary/60 bg-accent/50 text-foreground' : 'border-border bg-card text-muted-foreground'}`} data-testid={`moment-toggle-${moment.toLowerCase().replaceAll(' ', '-')}`}>{moments.includes(moment) && <Check size={12} className="mr-1 inline" />}{momentLabel[moment]}</button>)}</div></fieldset>
    <label className="block"><span className="mb-1.5 block text-xs font-semibold">Trigger keywords</span><textarea value={keywords} onChange={event => setKeywords(event.target.value)} rows={3} placeholder="flowers, gift, birthday" className="w-full resize-none rounded-xl border border-border bg-card px-3.5 py-3 text-sm outline-none focus:border-primary" data-testid="input-tag-keywords" /><small className="mt-1 block text-[10px] text-muted-foreground">Comma-separated. Longer matches take priority.</small></label>
    <button type="button" onClick={submit} disabled={!name.trim()} className="mt-5 w-full rounded-full bg-foreground py-3 text-sm font-semibold text-background disabled:opacity-40" data-testid="button-save-tag">Save tag</button>
  </ModalFrame>;
}
function ConfirmDialog({ title, text, onCancel, onConfirm }: { title: string; text: string; onCancel: () => void; onConfirm: () => void }) {
  return <ModalFrame title={title} onClose={onCancel}><p className="text-sm leading-6 text-muted-foreground">{text}</p><div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={onCancel} className="rounded-full border border-border py-2.5 text-xs font-semibold" data-testid="button-cancel-delete">Keep it</button><button type="button" onClick={onConfirm} className="rounded-full bg-destructive py-2.5 text-xs font-semibold text-destructive-foreground" data-testid="button-confirm-delete">Delete memory</button></div></ModalFrame>;
}
function Router() { return <Switch><Route path="/" component={RecallApp} /><Route><RecallApp /></Route></Switch>; }
export default function App() {
  return <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter>;
}
