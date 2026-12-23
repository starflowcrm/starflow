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
      className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#f68c50] px-4 py-2 text-sm font-medium text-[#051230] shadow-lg"
    >
      <span>Admin view: you are acting as {name}</span>
      <button onClick={exit} className="rounded-full bg-[#051230] px-3 py-1 text-xs text-white hover:opacity-90">
        Exit
      </button>
    </div>
  );
}
