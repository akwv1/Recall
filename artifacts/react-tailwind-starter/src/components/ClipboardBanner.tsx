import { useEffect, useState } from "react";
import { ClipboardCheck, Sparkles, X } from "lucide-react";
import { safeUrl } from "@/lib/recall";

interface ClipboardBannerProps {
  existingUrls: Set<string>;
  onQuickSaveUrl: (url: string) => void;
}

export function ClipboardBanner({ existingUrls, onQuickSaveUrl }: ClipboardBannerProps) {
  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [ignoredUrl, setIgnoredUrl] = useState<string>("");

  useEffect(() => {
    const checkClipboard = async () => {
      if (document.visibilityState !== "visible") return;
      if (!navigator.clipboard?.readText) return;

      try {
        const raw = (await navigator.clipboard.readText()).trim();
        const valid = safeUrl(raw);
        if (valid && valid !== ignoredUrl && !existingUrls.has(valid)) {
          setDetectedUrl(valid);
        } else {
          setDetectedUrl(null);
        }
      } catch {
        // Silently stay hidden if clipboard permission isn't granted or clipboard has no link
      }
    };

    void checkClipboard();
    document.addEventListener("visibilitychange", checkClipboard);
    window.addEventListener("focus", checkClipboard);
    return () => {
      document.removeEventListener("visibilitychange", checkClipboard);
      window.removeEventListener("focus", checkClipboard);
    };
  }, [existingUrls, ignoredUrl]);

  if (!detectedUrl) return null;

  let hostname = detectedUrl;
  try {
    hostname = new URL(detectedUrl).hostname.replace(/^www\./, "");
  } catch {
    // Keep full URL fallback
  }

  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2.5rem)] max-w-md rounded-2xl border border-border bg-card/95 backdrop-blur-md p-3.5 shadow-xl animate-appear">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              Add memory from clipboard?
            </p>
            <p className="truncate text-[11px] text-muted-foreground mt-0.5">
              {hostname}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onQuickSaveUrl(detectedUrl);
              setIgnoredUrl(detectedUrl);
              setDetectedUrl(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-foreground px-3.5 py-1.5 text-[11px] font-semibold text-background hover:opacity-90 transition"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setIgnoredUrl(detectedUrl);
              setDetectedUrl(null);
            }}
            aria-label="Dismiss clipboard popup"
            className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
