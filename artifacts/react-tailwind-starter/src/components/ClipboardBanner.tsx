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
  const [showIosPrompt, setShowIosPrompt] = useState<boolean>(false);
  const [dismissedSession, setDismissedSession] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>("");

  useEffect(() => {
    const checkClipboard = async () => {
      if (document.visibilityState !== "visible" || dismissedSession) return;

      const isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) &&
        !(window as unknown as { MSStream?: unknown }).MSStream;

      if (!navigator.clipboard?.readText) return;

      try {
        const raw = (await navigator.clipboard.readText()).trim();
        const valid = safeUrl(raw);
        if (valid && valid !== ignoredUrl && !existingUrls.has(valid)) {
          setDetectedUrl(valid);
          setShowIosPrompt(false);
        }
      } catch {
        // iOS blocks silent clipboard reads until tapped—show the floating prompt card when returning to the app
        if (isIos && !dismissedSession) {
          setShowIosPrompt(true);
        }
      }
    };

    void checkClipboard();
    document.addEventListener("visibilitychange", checkClipboard);
    window.addEventListener("focus", checkClipboard);
    return () => {
      document.removeEventListener("visibilitychange", checkClipboard);
      window.removeEventListener("focus", checkClipboard);
    };
  }, [existingUrls, ignoredUrl, dismissedSession]);

  const handleIosPasteSave = async () => {
    setStatusMsg("");
    try {
      const raw = (await navigator.clipboard.readText()).trim();
      const valid = safeUrl(raw);
      if (!valid) {
        setStatusMsg("No link found on your clipboard.");
        window.setTimeout(() => {
          setStatusMsg("");
          setShowIosPrompt(false);
          setDismissedSession(true);
        }, 2000);
        return;
      }
      if (existingUrls.has(valid)) {
        setStatusMsg("Already saved in your vault!");
        window.setTimeout(() => {
          setStatusMsg("");
          setShowIosPrompt(false);
          setDismissedSession(true);
        }, 2000);
        return;
      }
      onQuickSaveUrl(valid);
      setIgnoredUrl(valid);
      setDetectedUrl(null);
      setShowIosPrompt(false);
      setDismissedSession(true);
    } catch {
      setStatusMsg("Tap 'Allow Paste' when iOS asks.");
    }
  };

  if (!detectedUrl && !showIosPrompt) return null;

  let hostname = "";
  if (detectedUrl) {
    try {
      hostname = new URL(detectedUrl).hostname.replace(/^www\./, "");
    } catch {
      hostname = detectedUrl;
    }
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
              {statusMsg
                ? statusMsg
                : detectedUrl
                ? `Detected link from ${hostname}`
                : "Save whatever you just copied in one tap"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (detectedUrl) {
                onQuickSaveUrl(detectedUrl);
                setIgnoredUrl(detectedUrl);
                setDetectedUrl(null);
                setDismissedSession(true);
              } else {
                void handleIosPasteSave();
              }
            }}
            className="inline-flex items-center gap-1 rounded-full bg-foreground px-3.5 py-1.5 text-[11px] font-semibold text-background hover:opacity-90 transition"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            {detectedUrl ? "Save" : "Paste"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (detectedUrl) setIgnoredUrl(detectedUrl);
              setDetectedUrl(null);
              setShowIosPrompt(false);
              setDismissedSession(true);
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
