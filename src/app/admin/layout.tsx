"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { hasAdminToken, clearAdminToken } from "@/lib/adminApi";
import { BarChart3, Building2, CircleDollarSign, KeyRound, LayoutDashboard, LogOut, Radio } from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Loading } from "@/components/ui/states";
import { ThemeToggle } from "@/components/shell/AppShell";
import { SideNav, TabBar } from "@/components/shell/NavLinks";

const navItems = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/agencies", label: "Agencies", icon: Building2 },
  { href: "/admin/sales", label: "Sales", icon: CircleDollarSign },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/sessions", label: "Sessions", icon: Radio },
  { href: "/admin/reset-links", label: "Links", icon: KeyRound },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // Checked once, then every admin page change draws at once (the check still runs on each one)
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (pathname === "/admin/login") return;
    if (!hasAdminToken()) {
      router.replace("/admin/login");
    } else {
      setChecked(true);
    }
  }, [pathname, router]);

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  const items = navItems.map((item) => ({
    ...item,
    active: item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href),
  }));
  const exit = () => {
    clearAdminToken();
    router.push("/");
  };

  return (
    <div className="flex min-h-app">
      <aside className="sticky top-0 hidden h-app w-[68px] shrink-0 flex-col border-r bg-sidebar pb-3 md:flex lg:w-60">
        <div className="mx-3 my-4 flex h-10 items-center px-1.5 max-lg:justify-center max-lg:px-0">
          <LogoMark className="lg:hidden" />
          <Logo className="max-lg:hidden" />
        </div>
        <SideNav items={items} label="Admin" />
        <div className="flex items-center gap-1 px-3 max-lg:flex-col">
          <ThemeToggle />
          <Button variant="ghost" onClick={exit} aria-label="Exit admin" className="max-lg:w-10 max-lg:px-0">
            <LogOut /><span className="max-lg:hidden">Exit admin</span>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col max-md:pb-tabbar">
        <header className="sticky top-0 z-30 border-b bg-sidebar pt-safe md:hidden">
          <div className="flex h-14 items-center gap-1 px-2">
            <LogoMark className="mx-2 h-7 w-7" />
            <span className="flex-1 font-display text-lg font-semibold">Admin</span>
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={exit} aria-label="Exit admin"><LogOut /></Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-8 md:py-8">
          {checked ? children : <Loading />}
        </main>
      </div>
      <TabBar items={items} label="Admin" />
    </div>
  );
}
