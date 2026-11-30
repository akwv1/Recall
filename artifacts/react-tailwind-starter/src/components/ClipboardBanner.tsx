import { useEffect, useState } from "react";
import { ClipboardCheck, Link2, X } from "lucide-react";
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
        }
      } catch {
        // Browser blocked clipboard read without gesture—silently ignore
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
    <div className="mb-4 flex items-center justify-between gap-2.5 rounded-2xl border border-primary/30 bg-card px-3.5 py-2.5 shadow-xs animate-appear">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Link2 className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-foreground">Save copied link?</p>
          <p className="truncate text-[11px] text-muted-foreground">{hostname}</p>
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
          className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1.5 text-[11px] font-semibold text-background hover:opacity-90 transition"
        >
          <ClipboardCheck className="h-3 w-3" />
          Save
        </button>
        <button
          type="button"
          onClick={() => {
            setIgnoredUrl(detectedUrl);
            setDetectedUrl(null);
          }}
          aria-label="Dismiss copied link"
          className="rounded-full p-1 text-muted-foreground hover:bg-secondary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
