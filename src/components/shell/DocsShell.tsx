"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { AppShell, shellDrawn } from "@/components/shell/AppShell";
import { buttonVariants } from "@/components/ui/button";
import { getAuthData } from "@/lib/api";

/** Help pages: inside the app when signed in, a plain public page otherwise. */
export function DocsShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  // Coming from inside the app the answer is known at once, so the public page does not flash first
  const [signedIn, setSignedIn] = useState(() => shellDrawn() && !!getAuthData()?.token);
  useEffect(() => setSignedIn(!!getAuthData()?.token), []);

  if (signedIn) return <AppShell title={title} description={description}>{children}</AppShell>;

  return (
    <>
      <header className="border-b bg-sidebar pt-safe">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 md:px-8">
          <Link href="/" className="flex min-h-11 items-center rounded-lg"><Logo /></Link>
          <Link href="/login" className={buttonVariants({ variant: "secondary", size: "sm" })}>Sign in</Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 pb-safe md:px-8">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mb-6 mt-1 text-muted-foreground">{description}</p>
        {children}
      </main>
    </>
  );
}
