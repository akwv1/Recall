import { useState } from "react";
import { ArrowRight, Bookmark, Calendar, Check, Clock, Sparkles, X } from "lucide-react";

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const SLIDES = [
  {
    icon: Bookmark,
    title: "Capture in 2 Seconds",
    description:
      "Tap the + button at the bottom to save a quick note, photo, or link. Paste any YouTube video or website and Recall pulls the title, thumbnail, and tag automatically.",
    tip: "Try typing “buy mom flowers” or pasting a YouTube link!",
  },
  {
    icon: Sparkles,
    title: "Right-Moment Filtering",
    description:
      "Instead of one giant messy list, Recall groups items into Moments like Morning Briefing, Out & Running Errands, or Free 15 Mins—and auto-picks the right one for the time of day.",
    tip: "Customize your own Moments & hours anytime in Profile.",
  },
  {
    icon: Clock,
    title: "Zero-Guilt Shelf Life",
    description:
      "Choose how long each item stays active (24 hours, 7 days, or custom). When time runs out, items quietly move to Archived—never angry red overdue alerts.",
    tip: "Tap the Calendar icon on any card to send it to Google Calendar.",
  },
];

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isLast = step === SLIDES.length - 1;

  const handleFinish = () => {
    localStorage.setItem("recall_tutorial_seen", "1");
    setStep(0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-5 animate-appear">
      <div className="w-full max-w-sm rounded-3xl bg-card border border-border p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5">
            {SLIDES.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step ? "w-6 bg-primary" : "w-1.5 bg-border"
                }`}
              />
            ))}
          </div>
          <button
            onClick={handleFinish}
            aria-label="Close tutorial"
            className="rounded-full p-1 text-muted-foreground hover:bg-secondary transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 pt-1">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Icon className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">{slide.title}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{slide.description}</p>
          <div className="rounded-xl bg-secondary/80 px-3.5 py-2.5 text-xs font-medium text-foreground">
            💡 {slide.tip}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {step > 0 ? (
            <button
              onClick={() => setStep(step - 1)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground px-2 py-2"
            >
              Back
            </button>
          ) : (
            <button
              onClick={handleFinish}
              className="text-xs font-medium text-muted-foreground hover:text-foreground px-2 py-2"
            >
              Skip
            </button>
          )}

          <button
            onClick={() => (isLast ? handleFinish() : setStep(step + 1))}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 transition"
          >
            {isLast ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Got it
              </>
            ) : (
              <>
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
