import { useEffect, useMemo, useState } from "react";
import { Shuffle, Sparkles } from "lucide-react";
import { readableColor, SavedItem, Tag } from "@/lib/recall";

interface MemoryCollageProps {
  items: SavedItem[];
  tags: Tag[];
  onSelect: (item: SavedItem) => void;
}

export function MemoryCollage({ items, tags, onSelect }: MemoryCollageProps) {
  const [selectedTagId, setSelectedTagId] = useState<string>("all");
  const [seed, setSeed] = useState<number>(0);
    useEffect(() => {
    setSeed(0);
  }, [items.length]);

  const pool = useMemo(() => {
    if (selectedTagId === "all") return items;
    return items.filter((item) => item.tagId === selectedTagId);
  }, [items, selectedTagId]);

  const shuffled = useMemo(() => {
    if (pool.length <= 4) return pool;

    // When freshly opened or a new item was just added (seed === 0),
    // keep the newest item in slot 1 and shuffle the rest
    if (seed === 0) {
      const [newest, ...rest] = pool;
      let s = rest.length * 17 + 1;
      const nextRand = () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(nextRand() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      return [newest, ...rest.slice(0, 3)];
    }

    const copy = [...pool];
    let s = seed + copy.length * 17 + 1;
    const nextRand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, 4);
  }, [pool, seed]);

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
          onClick={() => setSeed((prev) => prev + 1)}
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
      {shuffled.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {shuffled.map((item) => {
            const media = item.photoDataUrl || item.thumbnailUrl;
            const tag = tags.find((t) => t.id === item.tagId);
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
