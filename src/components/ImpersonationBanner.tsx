"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { getImpersonation, endImpersonation } from "@/lib/api";

export function ImpersonationBanner() {
  const pathname = usePathname();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    setName(getImpersonation()?.name ?? null);
  }, [pathname]);

  if (name === null || pathname.startsWith("/admin")) return null;

  const exit = () => {
    endImpersonation();
    window.location.href = "/admin/agencies";
  };

  return (
    <div
      role="status"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[60] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-primary py-1.5 pl-4 pr-1.5 text-sm font-medium text-primary-foreground shadow-float md:bottom-4"
    >
      <span className="truncate">Admin view: you are acting as {name}</span>
      <button onClick={exit} className="min-h-9 rounded-full bg-indigo px-4 text-paper hover:bg-indigo-card">
        Exit
      </button>
    </div>
  );
}
