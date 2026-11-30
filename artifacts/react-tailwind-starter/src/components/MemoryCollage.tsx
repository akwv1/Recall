import { useCallback, useEffect, useMemo, useState } from "react";
import { Shuffle, Sparkles } from "lucide-react";
import { readableColor, SavedItem, Tag } from "@/lib/recall";

interface MemoryCollageProps {
  items: SavedItem[];
  tags: Tag[];
  onSelect: (item: SavedItem) => void;
}

function pickRandomFour(pool: SavedItem[], previousIds: string[], pinNewest: boolean): SavedItem[] {
  if (pool.length <= 4) return pool;

  if (pinNewest) {
    const [newest, ...rest] = pool;
    const shuffledRest = [...rest].sort(() => Math.random() - 0.5);
    return [newest, ...shuffledRest.slice(0, 3)];
  }

  let best = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
  // Try up to 8 times to ensure at least one tile or position actually changes
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
    const sameOrder =
      candidate.length === previousIds.length &&
      candidate.every((item, idx) => item.id === previousIds[idx]);
    if (!sameOrder) {
      best = candidate;
      break;
    }
  }
  return best;
}

function timeCapsuleLabel(createdAt: string): string | null {
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / 86400000);
  if (days >= 365) {
    const years = Math.floor(days / 365);
    return `${years}y ago`;
  }
  if (days >= 30) {
    const months = Math.floor(days / 30);
    return `${months}mo ago`;
  }
  if (days >= 7) return `${days}d ago`;
  return null;
}

export function MemoryCollage({ items, tags, onSelect }: MemoryCollageProps) {
  const [selectedTagId, setSelectedTagId] = useState<string>("all");
  const [displayedIds, setDisplayedIds] = useState<string[]>([]);

  const pool = useMemo(() => {
    if (selectedTagId === "all") return items;
    return items.filter((item) => item.tagId === selectedTagId);
  }, [items, selectedTagId]);

  const reshuffle = useCallback(
    (pinNewest = false) => {
      setDisplayedIds((prev) => pickRandomFour(pool, prev, pinNewest).map((i) => i.id));
    },
    [pool]
  );

  // Whenever items are added/removed or tag filter changes, immediately show the newest item + 3 random others
  useEffect(() => {
    reshuffle(true);
  }, [items.length, selectedTagId, reshuffle]);

  const visibleItems = useMemo(() => {
    const byId = new Map(pool.map((item) => [item.id, item]));
    const resolved = displayedIds
      .map((id) => byId.get(id))
      .filter((item): item is SavedItem => Boolean(item));
    return resolved.length > 0 ? resolved : pool.slice(0, 4);
  }, [pool, displayedIds]);

  if (items.length === 0) return null;

  return (
    <div className="mt-6 rounded-3xl border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted-foreground">
            Memory Board
          </span>
        </div>
        <button
          type="button"
          onClick={() => reshuffle(false)}
          disabled={pool.length <= 1}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:border-primary/40 disabled:opacity-40 transition"
        >
          <Shuffle className="h-3 w-3" />
          Shuffle
        </button>
      </div>

      {/* Tag group picker */}
      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedTagId("all")}
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
            selectedTagId === "all"
              ? "bg-foreground text-background"
              : "bg-secondary text-muted-foreground hover:text-foreground"
          }`}
        >
          All ({items.length})
        </button>
        {tags.map((tag) => {
          const count = items.filter((i) => i.tagId === tag.id).length;
          if (count === 0) return null;
          const active = selectedTagId === tag.id;
          return (
            <button
              key={tag.id}
              type="button"
              onClick={() => setSelectedTagId(tag.id)}
              style={active ? { backgroundColor: tag.color, color: readableColor(tag.color) } : undefined}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                active ? "ring-1 ring-primary/40" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {tag.name} ({count})
            </button>
          );
        })}
      </div>

      {/* 2x2 Collage Grid with Context Captions */}
      {visibleItems.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {visibleItems.map((item) => {
            const media = item.photoDataUrl || item.thumbnailUrl;
            const tag = tags.find((t) => t.id === item.tagId);
               <div className="flex flex-wrap items-center gap-1">
                 {tag && (
                   <span
                     style={{ backgroundColor: tag.color, color: readableColor(tag.color) }}
                     className="inline-block rounded-full px-2 py-0.5 text-[9px] font-semibold"
                   >
                     {tag.name}
                   </span>
                 )}
                 {capsule && (
                   <span className="inline-block rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
                     🕰️ {capsule}
                   </span>
                 )}
               </div>
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                className="group relative flex h-32 flex-col justify-end overflow-hidden rounded-2xl border border-border bg-secondary/50 p-3 text-left transition hover:border-primary/40"
              >
                {media ? (
                  <>
                    <img
                      src={media}
                      alt={item.title}
                      className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  </>
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-secondary to-card" />
                )}

                <div className="relative z-10 space-y-1">
                  {tag && (
                    <span
                      style={{ backgroundColor: tag.color, color: readableColor(tag.color) }}
                      className="inline-block rounded-full px-2 py-0.5 text-[9px] font-semibold"
                    >
                      {tag.name}
                    </span>
                  )}
                  <p
                    className={`line-clamp-2 text-xs font-semibold leading-snug ${
                      media ? "text-white" : "text-foreground"
                    }`}
                  >
                    {item.title || item.text}
                  </p>
                  {item.text && item.title && (
                    <p
                      className={`line-clamp-1 text-[10px] ${
                        media ? "text-white/80" : "text-muted-foreground"
                      }`}
                    >
                      {item.text}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 py-4 text-center text-xs text-muted-foreground">
          No memories in this tag yet.
        </p>
      )}
    </div>
  );
}
