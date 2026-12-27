"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { CardsSkeleton } from "@/components/ui/states";

/** Per-account numbers live on the analytics page with this account picked. */
export default function AccountAnalyticsPage() {
  const router = useRouter();
  const params = useParams();
  useEffect(() => { router.replace(`/analytics?account=${Number(params.id)}`); }, [router, params.id]);
  // The same outline the analytics page opens with, so the hop is not a bare spinner
  return <AppShell title="Analytics"><CardsSkeleton cards={3} /></AppShell>;
}
