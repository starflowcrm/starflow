"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loading } from "@/components/ui/states";

/** Per-account numbers live on the analytics page with this account picked. */
export default function AccountAnalyticsPage() {
  const router = useRouter();
  const params = useParams();
  useEffect(() => { router.replace(`/analytics?account=${Number(params.id)}`); }, [router, params.id]);
  return <Loading />;
}
