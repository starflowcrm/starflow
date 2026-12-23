"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthLayout } from "@/components/AuthLayout";
import { buttonVariants } from "@/components/ui/button";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage, recoveryApi } from "@/lib/api";

function Verify() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"working" | "done" | string>("working");

  useEffect(() => {
    if (!token) { setState("This link is missing its code."); return; }
    recoveryApi.verifyEmail(token).then(() => setState("done")).catch((err) => setState(errorMessage(err, "This link did not work.")));
  }, [token]);

  if (state === "working") return <Loading>Confirming...</Loading>;
  return (
    <div className="space-y-4">
      {state === "done" ? <Notice tone="success">Your email is confirmed.</Notice> : <Notice>{state} You can ask for a new link in Settings.</Notice>}
      <Link href="/inbox" className={buttonVariants({ size: "lg", className: "w-full" })}>Open Starflow</Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthLayout title="Confirm your email" description="One moment.">
      <Suspense><Verify /></Suspense>
    </AuthLayout>
  );
}
