"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminPage } from "@/components/admin/AdminPage";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";

interface Session {
  account_id: number;
  agency_id: number | null;
  phone: string | null;
  display_name: string | null;
  is_connected: boolean;
  session_status?: string | null;
}

export default function SessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSessions(await adminApi.getSessions());
    } catch (err) {
      setError(errorMessage(err, "Could not load sessions"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const connected = sessions.filter((s) => s.is_connected).length;

  return (
    <AdminPage
      title="Sessions"
      actions={!loading && !error && <span className="text-muted-foreground">{connected} of {sessions.length} connected</span>}
    >
      {error && <Notice onRetry={load}>{error}</Notice>}
      {loading && <Loading />}
      {!loading && !error && (
        <DataTable
          rows={sessions}
          rowKey={(s) => s.account_id}
          empty="No active Telegram sessions"
          columns={[
            { label: "Account", primary: true, render: (s) => s.display_name || "-" },
            { label: "Phone", render: (s) => s.phone || "-" },
            {
              label: "Status",
              render: (s) => (
                <Badge variant={s.is_connected ? "success" : "destructive"} className="capitalize">
                  {s.is_connected ? "Connected" : s.session_status && s.session_status !== "connected" ? s.session_status : "Disconnected"}
                </Badge>
              ),
            },
            { label: "Account ID", align: "right", render: (s) => s.account_id },
            { label: "Agency ID", align: "right", render: (s) => s.agency_id ?? "-" },
          ]}
        />
      )}
    </AdminPage>
  );
}
