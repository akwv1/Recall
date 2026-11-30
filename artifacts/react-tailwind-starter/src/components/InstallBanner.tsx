import { useEffect, useState } from "react";
import { Bookmark, Calendar, CheckCircle2, Download, Share, Sparkles, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [enteredBrowser, setEnteredBrowser] = useState(
    () => sessionStorage.getItem("recall_browser_mode") === "1"
  );
  const [isStandalone, setIsStandalone] = useState(true);
  const [hasSaveParam] = useState(
    () => typeof window !== "undefined" && window.location.search.includes("save=")
  );

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    setIsIos(/iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (isStandalone || enteredBrowser || hasSaveParam) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") setIsStandalone(true);
      return;
    }
    setShowIosGuide(true);
  };

  const handleContinueInBrowser = () => {
    sessionStorage.setItem("recall_browser_mode", "1");
    setEnteredBrowser(true);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background text-foreground flex flex-col justify-between px-6 py-10 max-w-md mx-auto">
      <div>
        <div className="flex items-center gap-4">
          <img
            src="/apple-touch-icon.png"
            alt="Recall App Icon"
            className="h-20 w-20 rounded-[22px] shadow-md border border-border object-cover"
          />
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              Free • Private • No Account
            </span>
            <h1 className="text-2xl font-bold tracking-tight mt-1">Recall</h1>
            <p className="text-sm text-muted-foreground">
              Save now. Surface at the right moment.
            </p>
          </div>
        </div>

        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
          Stop cluttering your reminders with casual links, gift ideas, and random thoughts.{" "}
          <span className="text-foreground font-medium">Recall</span> auto-tags what you save,
          shows it only when the moment fits, and quietly clears expired items with zero guilt.
        </p>

        <div className="mt-6 space-y-3">
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3.5">
            <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Right-Moment Contexts</p>
              <p className="text-xs text-muted-foreground">
                Errands show up when you’re out; videos wait for your free 15 minutes.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3.5">
            <Bookmark className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Smart Links & Auto-Tagging</p>
              <p className="text-xs text-muted-foreground">
                Paste any YouTube video or link to pull titles, thumbnails, and tags automatically.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3.5">
            <Calendar className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Zero-Guilt Shelf Life</p>
              <p className="text-xs text-muted-foreground">
                Set items to expire in 24h, 7d, or custom dates—no angry overdue alerts.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 space-y-3">
        <button
          onClick={handleInstall}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary py-3.5 text-sm font-semibold text-primary-foreground shadow-md hover:opacity-90 transition"
        >
          <Download className="h-4 w-4" />
          Install App
        </button>

        <button
          onClick={handleContinueInBrowser}
          className="w-full py-2 text-xs font-medium text-muted-foreground hover:text-foreground transition"
        >
          Try in browser first →
        </button>
      </div>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-card border border-border p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-base font-bold">Add Recall to Home Screen</p>
              <button
                onClick={() => setShowIosGuide(false)}
                className="rounded-full p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {isIos
                ? "Apple requires adding web apps manually in 2 quick taps:"
                : "Open your browser menu (⋮) and tap Install App or Add to Home Screen:"}
            </p>
            <div className="space-y-2 text-xs font-medium">
              <div className="flex items-center gap-2.5 rounded-xl bg-secondary p-3">
                <Share className="h-4 w-4 text-primary shrink-0" />
                <span>1. Tap the Share button at the bottom of Safari</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl bg-secondary p-3">
                <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                <span>2. Scroll down and tap “Add to Home Screen”</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
