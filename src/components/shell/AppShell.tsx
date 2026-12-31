"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Bot,
  ChevronLeft,
  ListChecks,
  Megaphone,
  Settings,
  CreditCard,
  HelpCircle,
  LogOut,
  MessageCircle,
  Moon,
  House,
  MoreHorizontal,
  Images,
  Smartphone,
  Sun,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SideNav, TabBar, tabClass, type NavItem } from "@/components/shell/NavLinks";
import { InstallHint } from "@/components/shell/InstallHint";
import { accountsApi, checkSignIn, clearAuth, getAuthData, getImpersonation, leaveSignedOut, type AuthData } from "@/lib/api";
import { landingFor } from "@/lib/shown";
import { disablePush } from "@/lib/push";
import { settleRefusal, starflowWS, type WSStatus } from "@/lib/ws";
import { cn } from "@/lib/utils";

// Every page renders its own shell, so the shell mounts again on each page change.
// Once the app is running the sign-in is read as the shell mounts, so the right
// menu is there from the first frame. Only the very first paint after a full
// load waits (it has to match what the server sent), and shows no menu until then.
let shellReady = false;
/** True once the app has drawn in this tab, so the sign-in can be read at once (help pages) */
export const shellDrawn = () => shellReady;

function useNavItems(role: AuthData["role"] | undefined) {
  const pathname = usePathname();
  const inVault = pathname === "/vault" || /^\/accounts\/[^/]+\/vault/.test(pathname);
  const item = (href: string, label: string, icon: NavItem["icon"], active = pathname.startsWith(href)) => ({
    href, label, icon, active,
  });

  const home = item("/home", "Home", House);
  const inbox = item("/inbox", "Inbox", MessageCircle);
  const help = item("/docs", "Help", HelpCircle);
  const settings = item("/settings", "Settings", Settings);
  // With one account there is nothing to pick: go straight to its vault
  const known: { id: number }[] | undefined = role ? accountsApi.list.last() : undefined;
  const vault = item(known?.length === 1 ? `/accounts/${known[0].id}/vault` : "/vault", "Vault", Images, inVault);
  // One entry for the scripts library, menus and games: /scripts and /sell are its tabs
  const scripts = item("/scripts", "Scripts & Games", Zap, pathname.startsWith("/scripts") || pathname.startsWith("/sell"));
  const analytics = item("/analytics", "Analytics", BarChart3);
  const pay = item("/pay", "My pay", Wallet);
  // Not known yet: no menu rather than the wrong one
  if (!role) return { all: [], tabs: [], more: [] };
  if (role !== "agency") return { all: [inbox, vault, scripts, pay, analytics, help, settings], tabs: [inbox, vault, scripts], more: [pay, analytics, help, settings] };

  const accounts = item("/accounts", "Accounts", Smartphone, pathname.startsWith("/accounts") && !inVault);
  // One entry for chatter accounts, teams and pay: /chatters and /teams are its tabs
  const chatters = item("/chatters", "Chatters & Teams", Users, pathname.startsWith("/chatters") || pathname.startsWith("/teams"));
  const billing = item("/billing", "Billing", CreditCard);
  const welcome = item("/welcome", "Get started", ListChecks);
  const channels = item("/channels", "Channels", Megaphone);
  const bots = item("/bots", "Bots", Bot);
  return {
    all: [home, inbox, accounts, bots, channels, vault, scripts, chatters, analytics, billing, settings, help],
    tabs: [home, inbox, accounts, vault],
    more: [bots, channels, scripts, chatters, analytics, billing, settings, welcome, help],
  };
}

const STATUS_TEXT: Record<WSStatus, string> = {
  online: "Connected",
  connecting: "Connecting...",
  offline: "Offline, reconnecting...",
  signed_out: "Signed out, please log in again",
};

/** The live connection as a small dot, with words beside it unless compact. */
export function ConnectionStatus({ className, compact }: { className?: string; compact?: boolean }) {
  const [status, setStatus] = useState<WSStatus>("connecting");

  useEffect(() => {
    setStatus(starflowWS.status);
    return starflowWS.on("status", (data) => setStatus(data.status as WSStatus));
  }, []);

  return (
    <span role="status" title={STATUS_TEXT[status]} className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", status === "online" ? "bg-success" : "animate-pulse bg-primary")} />
      <span className={compact ? "sr-only" : "max-lg:max-md:inline md:max-lg:sr-only"}>{STATUS_TEXT[status]}</span>
    </span>
  );
}

export function ThemeToggle({ withLabel }: { withLabel?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = !mounted || theme === "dark";

  return (
    <Button
      variant="ghost"
      size={withLabel ? "default" : "icon"}
      className={cn(withLabel && "w-full justify-start gap-3 px-3")}
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label="Toggle theme"
    >
      {dark ? <Sun /> : <Moon />}
      {withLabel && (dark ? "Light theme" : "Dark theme")}
    </Button>
  );
}

/** Keeps a full screen page exactly as tall as the space above the on-screen keyboard (iOS). */
function useKeyboardHeight(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!enabled || !vv || !el) return;
    const update = () => {
      const keyboard = window.innerHeight - vv.height > 120 && vv.scale === 1;
      el.style.height = keyboard ? `${vv.height}px` : "";
      el.toggleAttribute("data-keyboard", keyboard);
      if (keyboard) window.scrollTo(0, 0);
    };
    vv.addEventListener("resize", update);
    return () => vv.removeEventListener("resize", update);
  }, [enabled]);
  return ref;
}

/**
 * The frame around every signed-in screen: sidebar on desktop, title bar and
 * bottom tabs on phones.
 */
export function AppShell({
  title,
  description,
  back,
  actions,
  live,
  fill,
  immersive,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
  /** The page keeps a live connection open, so show its state */
  live?: boolean;
  /** The page manages its own scrolling (inbox) */
  fill?: boolean;
  /** Phones only: hide the title bar and tabs (open conversation) */
  immersive?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [auth, setAuth] = useState<AuthData | null>(() => (shellReady ? getAuthData() : null));
  const [moreOpen, setMoreOpen] = useState(false);
  const nav = useNavItems(auth?.role);
  const frameRef = useKeyboardHeight(!!fill);

  useEffect(() => {
    shellReady = true;
    setAuth(getAuthData());
  }, []);

  // The live link says the server refused the sign-in. One ordinary request shows if it is
  // really over (then the sign in page opens with a message); if not, the link is tried once more.
  useEffect(() => starflowWS.on("auth_failed", (data) => {
    const token = getAuthData()?.token;
    settleRefusal(data.again === true, checkSignIn, leaveSignedOut, () => {
      if (token && getAuthData()?.token === token) starflowWS.connect(token);
    });
  }), []);

  const logout = async () => {
    // While still signed in: stop push to this device for this login
    if (!getImpersonation()) await Promise.race([disablePush(), new Promise((done) => setTimeout(done, 3000))]);
    clearAuth();
    starflowWS.disconnect();
    router.push("/login");
  };

  const roleLabel = auth?.role === "chatter" ? "Chatter" : "Agency";

  return (
    <div ref={frameRef} className={cn("group/shell flex", fill ? "fixed inset-x-0 top-0 h-app overflow-hidden overscroll-none" : "min-h-app")}>
      <aside className={cn("hidden w-[68px] shrink-0 flex-col border-r bg-sidebar pb-3 md:flex lg:w-60", !fill && "sticky top-0 h-app")}>
        <Link href={landingFor(auth?.role)} aria-label={auth?.role === "agency" ? "Starflow home" : "Starflow inbox"} className="mx-3 my-4 flex h-10 items-center rounded-lg px-1.5 max-lg:justify-center max-lg:px-0">
          <LogoMark className="lg:hidden" />
          <Logo className="max-lg:hidden" />
        </Link>
        <SideNav items={nav.all} label="Main" />
        <div className="space-y-1 px-3">
          {live && <ConnectionStatus className="px-3 py-2 max-lg:justify-center" />}
          <div className="flex items-center gap-1 max-lg:flex-col lg:hidden">
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Log out" title="Log out"><LogOut /></Button>
          </div>
          <div className="hidden items-center gap-2.5 border-t px-1 pt-3 lg:flex">
            <Avatar name={auth?.name} className="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{auth?.name}</div>
              <div className="text-xs text-muted-foreground">{auth && roleLabel}</div>
            </div>
            <ThemeToggle />
            <Button variant="ghost" size="icon" className="-ml-2" onClick={logout} aria-label="Log out" title="Log out"><LogOut /></Button>
          </div>
        </div>
      </aside>

      <div className={cn("flex min-w-0 flex-1 flex-col", "max-md:pb-tabbar", immersive && "max-sm:pb-0", fill && "min-h-0")}>
        <header
          className={cn(
            "z-30 border-b bg-sidebar pt-safe md:hidden",
            fill ? "shrink-0" : "sticky top-0",
            immersive && "max-sm:hidden"
          )}
        >
          <div className="flex h-14 items-center gap-1 px-2">
            {back ? (
              <Link href={back.href} aria-label={`Back to ${back.label}`} className="flex h-11 w-11 items-center justify-center rounded-lg">
                <ChevronLeft className="h-5 w-5" />
              </Link>
            ) : (
              <LogoMark className="mx-2 h-7 w-7" />
            )}
            <div className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{title}</div>
            {live && <ConnectionStatus className="pr-2" />}
          </div>
        </header>

        {fill ? (
          children
        ) : (
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 md:px-8 md:py-8">
            <InstallHint />
            {back && (
              <Link href={back.href} className="mb-3 hidden items-center gap-1 text-muted-foreground hover:text-foreground md:inline-flex touch:min-h-10">
                <ChevronLeft className="h-4 w-4" />
                {back.label}
              </Link>
            )}
            <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4", !description && !actions && "max-md:hidden")}>
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold max-md:sr-only">{title}</h1>
                {description && <p className="mt-1 max-w-prose text-muted-foreground">{description}</p>}
              </div>
              {actions && <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>*]:flex-1">{actions}</div>}
            </div>
            {children}
          </main>
        )}
      </div>

      {(
        <TabBar items={nav.tabs} label="Main" className={immersive ? "max-sm:hidden" : undefined}>
          <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" className={tabClass(nav.more.some((i) => i.active))}>
            <MoreHorizontal className="h-[22px] w-[22px]" />
            More
          </button>
        </TabBar>
      )}

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{auth?.name ?? "Your account"}</DialogTitle>
            <p className="text-muted-foreground">{auth && roleLabel}</p>
          </DialogHeader>
          <div className="mt-4 space-y-1">
            {nav.more.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMoreOpen(false)}
                className="flex h-11 items-center gap-3 rounded-lg px-3 font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
            <ThemeToggle withLabel />
            <Button variant="ghost" className="w-full justify-start gap-3 px-3" onClick={logout}>
              <LogOut />
              Log out
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
