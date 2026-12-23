"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api";
import { disablePush, enablePush, pushState, setPushPreview, type PushState } from "@/lib/push";

/** Sound alerts while Starflow is open, and push to this device when it is not. */
export function AlertsDialog({
  open,
  onClose,
  sound,
  onToggleSound,
}: {
  open: boolean;
  onClose: () => void;
  sound: boolean;
  onToggleSound: () => void;
}) {
  const [state, setState] = useState<PushState | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = async () => {
    const now = await pushState();
    setState(now.state);
    setShowPreview(now.showPreview);
  };

  useEffect(() => {
    if (!open) return;
    setError("");
    refresh().catch(() => setState("unsupported"));
  }, [open]);

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(errorMessage(err, fallback));
    }
    await refresh().catch(() => {});
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Alerts</DialogTitle>
          <DialogDescription>Know about a new fan message without watching the screen.</DialogDescription>
        </DialogHeader>

        <div className="mt-4 divide-y rounded-xl border">
          <Row
            title="Sound while Starflow is open"
            detail="A short sound when a message arrives in another chat."
            action={<Button variant={sound ? "outline" : "default"} onClick={onToggleSound}>{sound ? "Turn off" : "Turn on"}</Button>}
          />

          {state === "on" ? (
            <>
              <Row
                title="Push to this device is on"
                detail="You get a notification here even when Starflow is closed. Tap it to open that chat."
                action={<Button variant="outline" disabled={busy} onClick={() => run(disablePush, "Could not turn push off")}>Turn off</Button>}
              />
              <Row
                title="Show the message text"
                detail={showPreview
                  ? "Notifications show the start of the message. Anyone who sees this screen can read it."
                  : "Notifications show only the account and the fan's name."}
                action={
                  <Button variant="outline" disabled={busy} aria-pressed={showPreview} onClick={() => run(() => setPushPreview(!showPreview), "Could not save that")}>
                    {showPreview ? "Hide text" : "Show text"}
                  </Button>
                }
              />
            </>
          ) : state === "off" ? (
            <Row
              title="Push to this device"
              detail="Starflow will ask to send notifications so you hear about new fan messages when the app is closed."
              action={<Button disabled={busy} onClick={() => run(() => enablePush(false), "Could not turn push on")}>{busy ? "Turning on..." : "Turn on"}</Button>}
            />
          ) : state === "needs-install" ? (
            <Row
              title="Push on iPhone and iPad"
              detail="Add Starflow to your home screen first (Share, then Add to Home Screen). Open it from there and come back to this screen."
            />
          ) : state === "blocked" ? (
            <Row
              title="Push is blocked"
              detail="Notifications for Starflow are turned off in this device's settings. Allow them there, then come back."
            />
          ) : state === "unsupported" ? (
            <Row title="Push to this device" detail="This browser cannot receive push notifications." />
          ) : (
            <Row title="Push to this device" detail="Checking..." />
          )}
        </div>

        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <p className="mt-3 text-xs text-muted-foreground">
          Push is set per device and per login. You only get messages for accounts you work on.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function Row({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 p-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
