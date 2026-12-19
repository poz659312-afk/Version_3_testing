"use client";

import { useEffect, useState } from "react";
import { Check, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Consent = "granted" | "denied" | null;

const consentStorageKey = "chameleon_ga_consent";
const measurementId = "G-5F0R8CEJQ9";
const consentChangedEvent = "chameleon_ga_consent_changed";

function readStoredConsent(): Consent {
  try {
    const saved = localStorage.getItem(consentStorageKey);
    return saved === "granted" || saved === "denied" ? saved : null;
  } catch {
    return null;
  }
}

export default function AnalyticsPrivacyControl() {
  const [consent, setConsent] = useState<Consent>(null);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setConsent(readStoredConsent());
    setHydrated(true);

    const sync = () => setConsent(readStoredConsent());
    window.addEventListener(consentChangedEvent, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(consentChangedEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function chooseConsent(next: Exclude<Consent, null>) {
    try {
      localStorage.setItem(consentStorageKey, next);
    } catch {
      setError("Your choice could not be saved. Tracking will remain off.");
      return;
    }

    setError(null);
    setConsent(next);

    const analyticsStorage = next === "granted" ? "granted" : "denied";
    window[`ga-disable-${measurementId}`] = analyticsStorage === "denied";
    window.gtag?.("consent", "update", { analytics_storage: analyticsStorage });
    window.dispatchEvent(new Event(consentChangedEvent));
  }

  const statusLabel =
    consent === "granted"
      ? "Analytics on"
      : consent === "denied"
        ? "Analytics off"
        : "Not set";

  return (
    <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-full border",
              consent === "granted"
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-muted/50 text-muted-foreground"
            )}
            aria-hidden="true"
          >
            {consent === "granted" ? (
              <ShieldCheck className="size-4" />
            ) : (
              <ShieldAlert className="size-4" />
            )}
          </span>
          <p className="font-outfit font-bold text-foreground">
            Analytics Privacy
          </p>
          <Badge
            variant="outline"
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
              consent === "granted"
                ? "border-primary/30 bg-primary/10 text-primary"
                : consent === "denied"
                  ? "border-border bg-muted/60 text-muted-foreground"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
            )}
          >
            {hydrated ? statusLabel : "Loading…"}
          </Badge>
        </div>
        <p className="max-w-xl text-xs leading-relaxed text-muted-foreground font-outfit">
          We use Google Analytics to understand how Chameleon is used. Tracking
          only runs with your permission — nothing is collected while analytics
          is off, and you can change your choice at any time here.
        </p>
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={consent === "denied" ? "default" : "outline"}
          className="h-9 rounded-full px-4 text-xs"
          onClick={() => chooseConsent("denied")}
          aria-pressed={consent === "denied"}
        >
          {consent === "denied" ? <Check className="size-3.5" /> : null}
          Reject
        </Button>
        <Button
          type="button"
          size="sm"
          variant={consent === "granted" ? "default" : "outline"}
          className="h-9 rounded-full px-4 text-xs"
          onClick={() => chooseConsent("granted")}
          aria-pressed={consent === "granted"}
        >
          {consent === "granted" ? <Check className="size-3.5" /> : null}
          Accept
        </Button>
      </div>
    </div>
  );
}
