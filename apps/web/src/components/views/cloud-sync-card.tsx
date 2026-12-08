"use client";

import type { Session } from "@supabase/supabase-js";
import { CloudDownload, CloudUpload, LogOut } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { TextField } from "@/components/forms/form-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useFinanceStore } from "@/lib/store/finance-store";
import {
  currentSession,
  isSyncConfigured,
  onSessionChange,
  pullSnapshot,
  pushSnapshot,
  sendSignInCode,
  signOut,
  verifySignInCode,
} from "@/lib/sync/cloud";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(email.trim())) return toast.error("Enter a valid email address.");
    setBusy(true);
    try {
      if (!sent) {
        await sendSignInCode(email.trim());
        setSent(true);
        toast.success("Check your email for a sign-in code or link.");
      } else {
        await verifySignInCode(email.trim(), code.trim());
      }
    } catch (error) {
      toast.error(message(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid max-w-md gap-3" noValidate>
      <TextField id="sync-email" label="Email" value={email} onChange={setEmail} placeholder="you@example.com" />
      {sent && <TextField id="sync-code" label="Code from the email" inputMode="numeric" value={code} onChange={setCode} />}
      <Button type="submit" disabled={busy} className="justify-self-start">
        {sent ? "Sign in" : "Email me a code"}
      </Button>
    </form>
  );
}

function SyncControls({ session }: { session: Session }) {
  const replaceData = useFinanceStore((s) => s.replaceData);
  const [cloudSavedAt, setCloudSavedAt] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const userId = session.user.id;

  useEffect(() => {
    let cancelled = false;
    pullSnapshot(userId).then(
      (snapshot) => !cancelled && setCloudSavedAt(snapshot?.updatedAt ?? null),
      (error: unknown) => !cancelled && toast.error(message(error)),
    );
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      toast.error(message(error));
    } finally {
      setBusy(false);
    }
  };

  const upload = () =>
    run(async () => {
      setCloudSavedAt(await pushSnapshot(userId, useFinanceStore.getState().data));
      toast.success("This device's plan is now the cloud copy.");
    });

  const download = () =>
    run(async () => {
      const snapshot = await pullSnapshot(userId);
      if (!snapshot) return void toast.info("There is no cloud copy yet. Upload this device first.");
      replaceData(snapshot.data);
      setCloudSavedAt(snapshot.updatedAt);
      toast.success("Cloud copy loaded on this device.");
    });

  return (
    <div className="grid gap-3">
      <p className="text-sm">
        Signed in as <span className="font-medium">{session.user.email}</span>.{" "}
        <span className="text-muted-foreground">
          {cloudSavedAt === undefined
            ? "Checking the cloud copy..."
            : cloudSavedAt === null
              ? "No cloud copy yet."
              : `Cloud copy saved ${new Date(cloudSavedAt).toLocaleString()}.`}
        </span>
      </p>
      <p className="text-sm text-muted-foreground">
        Sync is manual so one device never silently overwrites another. Upload replaces the cloud copy; download replaces this device&apos;s plan.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={upload} disabled={busy}>
          <CloudUpload /> Upload this device
        </Button>
        <Button variant="outline" onClick={download} disabled={busy || !cloudSavedAt}>
          <CloudDownload /> Use cloud copy
        </Button>
        <Button variant="ghost" onClick={() => run(signOut)} disabled={busy}>
          <LogOut /> Sign out
        </Button>
      </div>
    </div>
  );
}

function ConfiguredSync() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    currentSession().then(
      (s) => !cancelled && setSession(s),
      (error: unknown) => {
        if (cancelled) return;
        setSession(null);
        toast.error(message(error));
      },
    );
    void onSessionChange((s) => setSession(s)).then((stop) => (cancelled ? stop() : (unsubscribe = stop)));
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);
  if (session === undefined) return <p className="text-sm text-muted-foreground">Checking sign-in...</p>;
  return session ? <SyncControls session={session} /> : <SignIn />;
}

export function CloudSyncCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cloud sync</CardTitle>
        <CardDescription>
          Optional. Signing in stores one copy of your plan in a Postgres database protected by row-level security, so you can move it between devices.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isSyncConfigured() ? (
          <ConfiguredSync />
        ) : (
          <p className="text-sm text-muted-foreground">
            Sync is not set up on this deployment. UtoFinance works fully offline; use backups to move your plan between devices.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
