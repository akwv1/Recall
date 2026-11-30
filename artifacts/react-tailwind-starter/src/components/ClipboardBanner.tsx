import { useEffect, useState } from "react";
import { ClipboardCheck, ClipboardPaste, Link2, X } from "lucide-react";
import { safeUrl } from "@/lib/recall";

interface ClipboardBannerProps {
  existingUrls: Set<string>;
  onQuickSaveUrl: (url: string) => void;
}

export function ClipboardBanner({ existingUrls, onQuickSaveUrl }: ClipboardBannerProps) {
  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [ignoredUrl, setIgnoredUrl] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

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
        // iOS requires a direct tap gesture—fallback pill below handles it!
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

  const handleManualPasteTap = async () => {
    setErrorMsg("");
    try {
      const raw = (await navigator.clipboard.readText()).trim();
      const valid = safeUrl(raw);
      if (!valid) {
        setErrorMsg("No link found on your clipboard.");
        window.setTimeout(() => setErrorMsg(""), 2500);
        return;
      }
      if (existingUrls.has(valid)) {
        setErrorMsg("That link is already saved!");
        window.setTimeout(() => setErrorMsg(""), 2500);
        return;
      }
      onQuickSaveUrl(valid);
      setIgnoredUrl(valid);
      setDetectedUrl(null);
    } catch {
      setErrorMsg("Tap 'Allow Paste' when prompted by iOS.");
      window.setTimeout(() => setErrorMsg(""), 3000);
    }
  };

  if (detectedUrl) {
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

  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => void handleManualPasteTap()}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground hover:border-primary/40 hover:text-foreground transition"
      >
        <ClipboardPaste className="h-3.5 w-3.5 text-primary" />
        1-tap paste link
      </button>
      {errorMsg && <span className="text-[11px] font-medium text-primary">{errorMsg}</span>}
    </div>
  );
}
