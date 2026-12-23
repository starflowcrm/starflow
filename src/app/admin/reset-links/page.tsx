"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminPage } from "@/components/admin/AdminPage";
import { Button } from "@/components/ui/button";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";

interface LinkRow { id: number; kind: string; role: string; email: string; agency_id: number; url: string; created_at: string | null; expires_at: string | null }

export default function ResetLinksPage() {
  const [data, setData] = useState<{ mail_configured: boolean; links: LinkRow[] } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);

  const load = useCallback(() => {
    setError("");
    adminApi.resetLinks().then(setData).catch((err) => setError(errorMessage(err, "Could not load links")));
  }, []);
  useEffect(load, [load]);

  return (
    <AdminPage title="Links to hand over">
      {error && <Notice onRetry={load}>{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <Notice tone="info">
            {data.mail_configured
              ? "Email sending is on. Only links that could not be emailed show here."
              : "Email sending is not set up, so password reset and email confirmation links wait here. Check that the person asking really owns the email, then send them the link yourself."}
          </Notice>
          {data.links.length === 0 && <div className="rounded-xl border bg-card px-6 py-12 text-center text-muted-foreground">No open links</div>}
          <ul className="space-y-3">
            {data.links.map((link) => (
              <li key={link.id} className="space-y-2 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="break-all font-medium">{link.email}</span>
                  <span className="text-muted-foreground">{link.kind === "reset" ? "Password reset" : "Email confirmation"}, {link.role}</span>
                </div>
                <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{link.url}</p>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">Works until {link.expires_at ? new Date(link.expires_at).toLocaleString() : "-"}</span>
                  <Button variant="secondary" size="sm" onClick={() => navigator.clipboard.writeText(link.url).then(() => setCopied(link.id))}>
                    {copied === link.id ? "Copied" : "Copy link"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </AdminPage>
  );
}
