"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { getAuthData } from "@/lib/api";
import { landingFor } from "@/lib/shown";
import { cn } from "@/lib/utils";

const LINKS = [
  ["#features", "Features"],
  ["#how-it-works", "How it works"],
  ["#pricing", "Pricing"],
  ["#faq", "FAQ"],
];

export function LandingNav() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Signed-in people skip the landing page
  useEffect(() => {
    const auth = getAuthData();
    if (auth?.token) router.replace(landingFor(auth.role));
  }, [router]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 border-b border-paper/5 pt-safe", open ? "bg-indigo-deep" : "bg-indigo-deep/85 backdrop-blur-md")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 md:px-6">
        <Link href="/" aria-label="Starflow home" className="flex min-h-11 items-center rounded-lg"><Logo /></Link>
        <nav aria-label="Main" className="hidden items-center gap-8 text-muted-foreground md:flex">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className="rounded transition-colors hover:text-foreground touch:inline-flex touch:min-h-10 touch:items-center">{label}</a>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Link href="/login" className={cn(buttonVariants({ variant: "ghost" }), "max-md:hidden")}>Sign in</Link>
          <Link href="/signup" className={buttonVariants()}>Get started</Link>
          <Button variant="ghost" size="icon" className="-mr-2 md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-paper/5 px-5 pb-6 pt-2 md:hidden">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="flex h-12 items-center border-b border-paper/5 text-base font-medium">{label}</a>
          ))}
          <Link href="/login" className="flex h-12 items-center text-base font-medium">Sign in</Link>
        </nav>
      )}
    </header>
  );
}
